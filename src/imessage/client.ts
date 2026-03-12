import { spawn as nodeSpawn } from "node:child_process";
import { createInterface, type Interface } from "node:readline";

type SpawnedProcess = {
  stdout: NodeJS.ReadableStream;
  stderr: NodeJS.ReadableStream;
  stdin: NodeJS.WritableStream;
  on(event: "close", listener: (code: number | null) => void): unknown;
  on(event: "error", listener: (error: Error) => void): unknown;
};

type SpawnFn = (
  command: string,
  args: string[],
  options: { stdio: ["pipe", "pipe", "pipe"] },
) => SpawnedProcess;

type PendingRequest = {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
};

type JsonRpcMessage = {
  id?: number | null;
  result?: unknown;
  error?: { message?: string };
};

export class IMessageRpcClient {
  private child: SpawnedProcess | null = null;
  private reader: Interface | null = null;
  private nextId = 1;
  private readonly pending = new Map<number, PendingRequest>();
  private readonly closed: Promise<void>;
  private closedResolve: (() => void) | null = null;

  constructor(
    private readonly options: {
      cliPath: string;
      dbPath?: string;
      spawn?: SpawnFn;
      onNotification?: (message: { method: string; params?: unknown }) => void;
    },
  ) {
    this.closed = new Promise((resolve) => {
      this.closedResolve = resolve;
    });
  }

  async start(): Promise<void> {
    if (this.child) {
      return;
    }
    const spawn = this.options.spawn ?? nodeSpawn;
    const args = ["rpc"];
    if (this.options.dbPath) {
      args.push("--db", this.options.dbPath);
    }
    this.child = spawn(this.options.cliPath, args, { stdio: ["pipe", "pipe", "pipe"] });
    this.reader = createInterface({ input: this.child.stdout });
    this.reader.on("line", (line) => this.handleLine(line.trim()));
    this.child.on("error", (error) => {
      this.rejectAll(error);
      this.closedResolve?.();
    });
    this.child.on("close", () => {
      this.rejectAll(new Error("imessage rpc closed"));
      this.closedResolve?.();
    });
  }

  async stop(): Promise<void> {
    if (!this.child) {
      return;
    }
    this.reader?.close();
    this.reader = null;
    this.child.stdin.end();
    this.child = null;
    await this.closed;
  }

  async waitForClose(): Promise<void> {
    await this.closed;
  }

  async request<T>(method: string, params: Record<string, unknown>): Promise<T> {
    if (!this.child) {
      throw new Error("imessage rpc not started");
    }
    const id = this.nextId++;
    this.child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    return await new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: (value) => resolve(value as T), reject });
    });
  }

  private handleLine(line: string): void {
    if (!line) {
      return;
    }
    const parsed = JSON.parse(line) as JsonRpcMessage;
    if (typeof (parsed as { method?: unknown }).method === "string" && parsed.id == null) {
      this.options.onNotification?.({
        method: (parsed as { method: string }).method,
        params: (parsed as { params?: unknown }).params,
      });
      return;
    }
    if (typeof parsed.id !== "number") {
      return;
    }
    const pending = this.pending.get(parsed.id);
    if (!pending) {
      return;
    }
    this.pending.delete(parsed.id);
    if (parsed.error?.message) {
      pending.reject(new Error(parsed.error.message));
      return;
    }
    pending.resolve(parsed.result);
  }

  private rejectAll(error: Error): void {
    for (const pending of this.pending.values()) {
      pending.reject(error);
    }
    this.pending.clear();
  }
}
