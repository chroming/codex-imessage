# Codex iMessage Bridge Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local macOS service that receives iMessage messages through `imsg rpc`, routes them into local `codex` CLI sessions, and sends results back over iMessage with queued per-chat execution and configurable reply modes.

**Architecture:** A small TypeScript service owns five boundaries: config loading, iMessage transport, command routing, durable chat/session state, and Codex process execution. The runtime keeps one FIFO worker per chat, persists bindings to disk, parses machine-readable events from Codex stdout, and sends replies through the same `imsg rpc` channel.

**Tech Stack:** Node.js, TypeScript, Vitest, Zod, `imsg` CLI, local `codex` CLI

---

## Chunk 1: Scaffold And Core Parsing

### Task 1: Bootstrap the TypeScript/Vitest project

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vitest.config.ts`
- Create: `.gitignore`
- Create: `src/index.ts`
- Create: `src/utils/fs.ts`
- Test: `test/smoke/project-smoke.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";
import { fileExists } from "../../src/utils/fs";

describe("project bootstrap", () => {
  it("can resolve a file existence check", async () => {
    await expect(fileExists(__filename)).resolves.toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- --run test/smoke/project-smoke.test.ts`
Expected: FAIL because `package.json` or the tested module does not exist yet

- [ ] **Step 3: Write minimal implementation**

```json
{
  "name": "codex-imessage",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "dev": "tsx src/index.ts",
    "test": "vitest run"
  },
  "dependencies": {
    "zod": "^3.25.0"
  },
  "devDependencies": {
    "@types/node": "^24.0.0",
    "tsx": "^4.20.0",
    "typescript": "^5.8.0",
    "vitest": "^3.2.0"
  }
}
```

```ts
import { access } from "node:fs/promises";

export async function fileExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- --run test/smoke/project-smoke.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add package.json tsconfig.json vitest.config.ts .gitignore src/index.ts src/utils/fs.ts test/smoke/project-smoke.test.ts
git commit -m "chore: bootstrap codex imessage project"
```

### Task 2: Add config loading and startup preflight

**Files:**
- Create: `src/config/schema.ts`
- Create: `src/config/load.ts`
- Create: `src/config/types.ts`
- Create: `test/fixtures/config/minimal.json`
- Create: `test/config/load-config.test.ts`
- Modify: `src/index.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config/load";

describe("loadConfig", () => {
  it("parses a minimal config and validates required paths", async () => {
    const config = await loadConfig({
      path: "test/fixtures/config/minimal.json",
      exists: async () => true,
      which: async (bin) => `/usr/local/bin/${bin}`,
    });

    expect(config.codex.bin).toBe("codex");
    expect(config.reply.defaultMode).toBe("final");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- --run test/config/load-config.test.ts`
Expected: FAIL because config loader/schema does not exist

- [ ] **Step 3: Write minimal implementation**

```ts
import { z } from "zod";

export const ConfigSchema = z.object({
  imessage: z.object({
    cliPath: z.string().min(1).default("imsg"),
    dbPath: z.string().min(1),
  }),
  service: z.object({
    statePath: z.string().min(1),
  }),
  codex: z.object({
    bin: z.string().min(1).default("codex"),
    cwd: z.string().min(1),
    args: z.array(z.string()).default([]),
  }),
  reply: z.object({
    defaultMode: z.enum(["stream", "final"]).default("final"),
    defaultStreamChunkChars: z.number().int().min(50).max(2000).default(100),
    maxMessageChars: z.number().int().positive().default(4000),
    sendStartNotice: z.boolean().default(true),
    longRunNoticeSeconds: z.number().int().nonnegative().default(10),
  }),
  logging: z.object({
    level: z.enum(["debug", "info", "warn", "error"]).default("info"),
  }),
});
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- --run test/config/load-config.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/config/schema.ts src/config/load.ts src/config/types.ts src/index.ts test/fixtures/config/minimal.json test/config/load-config.test.ts
git commit -m "feat: add config loader and startup preflight"
```

### Task 3: Implement inbound notification parsing and command parsing

**Files:**
- Create: `src/imessage/notification.ts`
- Create: `src/imessage/types.ts`
- Create: `src/router/commands.ts`
- Create: `test/imessage/notification.test.ts`
- Create: `test/router/commands.test.ts`

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it } from "vitest";
import { parseNotification } from "../../src/imessage/notification";

describe("parseNotification", () => {
  it("accepts an inbound imessage notification payload", () => {
    const result = parseNotification({
      message: { chat_id: 42, sender: "+15551234567", text: "new fix this", is_from_me: false },
    });

    expect(result?.chat.chatKey).toBe("chat_id:42");
  });
});
```

```ts
import { describe, expect, it } from "vitest";
import { parseCommand } from "../../src/router/commands";

describe("parseCommand", () => {
  it("parses lifecycle and preference commands", () => {
    expect(parseCommand("new ship it")).toEqual({ kind: "new", prompt: "ship it" });
    expect(parseCommand("reset")).toEqual({ kind: "reset" });
    expect(parseCommand("mode stream")).toEqual({ kind: "mode", mode: "stream" });
    expect(parseCommand("chunk 120")).toEqual({ kind: "chunk", value: 120 });
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- --run test/imessage/notification.test.ts test/router/commands.test.ts`
Expected: FAIL because parser modules do not exist

- [ ] **Step 3: Write minimal implementation**

```ts
export function resolveChatKey(message: IMessagePayload): string {
  if (typeof message.chat_id === "number") return `chat_id:${message.chat_id}`;
  if (message.chat_guid?.trim()) return `chat_guid:${message.chat_guid.trim()}`;
  if (message.chat_identifier?.trim()) return `chat_identifier:${message.chat_identifier.trim()}`;
  throw new Error("missing chat identifier");
}
```

```ts
export function parseCommand(text: string): ParsedCommand {
  const trimmed = text.trim();
  if (trimmed.startsWith("new ")) return { kind: "new", prompt: trimmed.slice(4).trim() };
  if (trimmed === "reset") return { kind: "reset" };
  if (trimmed === "status") return { kind: "status" };
  if (trimmed === "mode stream") return { kind: "mode", mode: "stream" };
  if (trimmed === "mode final") return { kind: "mode", mode: "final" };
  if (/^chunk\s+\d+$/.test(trimmed)) return { kind: "chunk", value: Number(trimmed.split(/\s+/)[1]) };
  return { kind: "message", text: trimmed };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- --run test/imessage/notification.test.ts test/router/commands.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/imessage/notification.ts src/imessage/types.ts src/router/commands.ts test/imessage/notification.test.ts test/router/commands.test.ts
git commit -m "feat: add inbound notification and command parsing"
```

## Chunk 2: Durable State And Codex Event Handling

### Task 4: Implement the persistent session store

**Files:**
- Create: `src/sessions/types.ts`
- Create: `src/sessions/store.ts`
- Create: `test/sessions/store.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";
import { SessionStore } from "../../src/sessions/store";

describe("SessionStore", () => {
  it("persists chat bindings and preferences", async () => {
    const store = new SessionStore({ statePath: "test/tmp/state.json" });

    await store.upsert({
      chatKey: "chat_id:42",
      codexSessionId: "thread-1",
      cwd: "/tmp/project",
      replyMode: "stream",
      streamChunkChars: 120,
    });

    const reloaded = new SessionStore({ statePath: "test/tmp/state.json" });
    await reloaded.load();

    expect(reloaded.get("chat_id:42")?.codexSessionId).toBe("thread-1");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- --run test/sessions/store.test.ts`
Expected: FAIL because store does not exist

- [ ] **Step 3: Write minimal implementation**

```ts
export class SessionStore {
  private state: Record<string, ChatBinding> = {};

  async upsert(binding: ChatBinding): Promise<void> {
    this.state[binding.chatKey] = binding;
    await this.flush();
  }

  get(chatKey: string): ChatBinding | undefined {
    return this.state[chatKey];
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- --run test/sessions/store.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/sessions/types.ts src/sessions/store.ts test/sessions/store.test.ts
git commit -m "feat: add persistent chat session store"
```

### Task 5: Implement Codex event parsing and output accumulation

**Files:**
- Create: `src/codex/types.ts`
- Create: `src/codex/event-parser.ts`
- Create: `test/codex/event-parser.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";
import { consumeCodexEventLine } from "../../src/codex/event-parser";

describe("consumeCodexEventLine", () => {
  it("captures session ids and visible assistant text from stdout JSON events", () => {
    const state = createCodexParseState();

    consumeCodexEventLine(state, "{\"type\":\"thread.started\",\"thread_id\":\"thread-1\"}");
    consumeCodexEventLine(
      state,
      "{\"type\":\"item.completed\",\"item\":{\"type\":\"agent_message\",\"text\":\"Hello\"}}",
    );

    expect(state.threadId).toBe("thread-1");
    expect(state.visibleText).toBe("Hello");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- --run test/codex/event-parser.test.ts`
Expected: FAIL because parser module does not exist

- [ ] **Step 3: Write minimal implementation**

```ts
export function consumeCodexEventLine(state: CodexParseState, line: string): void {
  const parsed = JSON.parse(line) as Record<string, unknown>;
  if (parsed.type === "thread.started" && typeof parsed.thread_id === "string") {
    state.threadId = parsed.thread_id;
    return;
  }
  if (parsed.type === "item.completed" && isAgentMessage(parsed.item)) {
    state.visibleText += parsed.item.text;
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- --run test/codex/event-parser.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/codex/types.ts src/codex/event-parser.ts test/codex/event-parser.test.ts
git commit -m "feat: add codex event parsing"
```

### Task 6: Implement the Codex runner wrapper

**Files:**
- Create: `src/codex/runner.ts`
- Create: `test/codex/runner.test.ts`
- Modify: `src/codex/event-parser.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it, vi } from "vitest";
import { runCodexNew } from "../../src/codex/runner";

describe("runCodexNew", () => {
  it("spawns codex exec in the configured cwd and returns the discovered thread id", async () => {
    const spawn = vi.fn(() => fakeChildWithStdout([
      "{\"type\":\"thread.started\",\"thread_id\":\"thread-1\"}",
      "{\"type\":\"turn.completed\"}",
    ]));

    const result = await runCodexNew({
      prompt: "build it",
      cwd: "/tmp/project",
      codexBin: "codex",
      extraArgs: [],
      spawn,
    });

    expect(spawn).toHaveBeenCalledWith(
      "codex",
      ["exec", "--json", "build it"],
      expect.objectContaining({ cwd: "/tmp/project" }),
    );
    expect(result.threadId).toBe("thread-1");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- --run test/codex/runner.test.ts`
Expected: FAIL because runner module does not exist

- [ ] **Step 3: Write minimal implementation**

```ts
export async function runCodexNew(params: RunCodexParams): Promise<RunCodexResult> {
  return await runCodexProcess({
    command: params.codexBin,
    args: ["exec", "--json", ...params.extraArgs, params.prompt],
    cwd: params.cwd,
    spawn: params.spawn,
  });
}

export async function runCodexResume(params: ResumeCodexParams): Promise<RunCodexResult> {
  return await runCodexProcess({
    command: params.codexBin,
    args: ["exec", "resume", "--json", params.sessionId, params.prompt],
    cwd: params.cwd,
    spawn: params.spawn,
  });
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- --run test/codex/runner.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/codex/runner.ts src/codex/event-parser.ts test/codex/runner.test.ts
git commit -m "feat: add codex process runner"
```

## Chunk 3: Queueing, Transport, And Runtime Wiring

### Task 7: Implement the per-chat queue manager

**Files:**
- Create: `src/sessions/queue.ts`
- Create: `test/sessions/queue.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";
import { ChatQueueManager } from "../../src/sessions/queue";

describe("ChatQueueManager", () => {
  it("runs jobs for the same chat serially", async () => {
    const events: string[] = [];
    const queue = new ChatQueueManager();

    await Promise.all([
      queue.enqueue("chat_id:42", async () => {
        events.push("a:start");
        await Promise.resolve();
        events.push("a:end");
      }),
      queue.enqueue("chat_id:42", async () => {
        events.push("b:start");
        events.push("b:end");
      }),
    ]);

    expect(events).toEqual(["a:start", "a:end", "b:start", "b:end"]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- --run test/sessions/queue.test.ts`
Expected: FAIL because queue module does not exist

- [ ] **Step 3: Write minimal implementation**

```ts
export class ChatQueueManager {
  private tails = new Map<string, Promise<void>>();

  enqueue<T>(chatKey: string, job: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(chatKey) ?? Promise.resolve();
    const current = previous.then(job, job);
    this.tails.set(chatKey, current.then(() => undefined, () => undefined));
    return current;
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- --run test/sessions/queue.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/sessions/queue.ts test/sessions/queue.test.ts
git commit -m "feat: add per-chat queue manager"
```

### Task 8: Implement the iMessage RPC client and outbound send adapter

**Files:**
- Create: `src/imessage/client.ts`
- Create: `src/imessage/send.ts`
- Create: `test/imessage/client.test.ts`
- Create: `test/imessage/send.test.ts`

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it, vi } from "vitest";
import { IMessageRpcClient } from "../../src/imessage/client";

describe("IMessageRpcClient", () => {
  it("writes JSON-RPC requests and resolves responses", async () => {
    const child = fakeRpcChild();
    const client = new IMessageRpcClient({ spawn: vi.fn(() => child), cliPath: "imsg" });

    await client.start();
    const request = client.request("send", { text: "hello", to: "+15551234567" });

    child.stdout.emitLine("{\"id\":1,\"result\":{\"messageId\":\"m1\"}}");

    await expect(request).resolves.toEqual({ messageId: "m1" });
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- --run test/imessage/client.test.ts test/imessage/send.test.ts`
Expected: FAIL because client/send modules do not exist

- [ ] **Step 3: Write minimal implementation**

```ts
export class IMessageRpcClient {
  async request<T>(method: string, params: Record<string, unknown>): Promise<T> {
    const id = ++this.nextId;
    this.child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    return await new Promise<T>((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- --run test/imessage/client.test.ts test/imessage/send.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/imessage/client.ts src/imessage/send.ts test/imessage/client.test.ts test/imessage/send.test.ts
git commit -m "feat: add imessage rpc transport"
```

### Task 9: Wire the dispatcher and service runtime

**Files:**
- Create: `src/router/dispatcher.ts`
- Create: `src/runtime/service.ts`
- Create: `test/runtime/service.test.ts`
- Modify: `src/index.ts`
- Modify: `src/sessions/store.ts`

- [ ] **Step 1: Write the failing integration-style test**

```ts
import { describe, expect, it, vi } from "vitest";
import { createService } from "../../src/runtime/service";

describe("service runtime", () => {
  it("handles new, continue, reset, and reply mode commands end to end", async () => {
    const sendText = vi.fn();
    const runCodexNew = vi.fn().mockResolvedValue({ threadId: "thread-1", visibleText: "done" });
    const runCodexResume = vi.fn().mockResolvedValue({ threadId: "thread-1", visibleText: "next" });

    const service = createService({
      sendText,
      runCodexNew,
      runCodexResume,
      store: inMemoryStore(),
    });

    await service.handleInbound(inbound("chat_id:42", "new build feature"));
    await service.handleInbound(inbound("chat_id:42", "continue"));
    await service.handleInbound(inbound("chat_id:42", "mode stream"));
    await service.handleInbound(inbound("chat_id:42", "chunk 120"));
    await service.handleInbound(inbound("chat_id:42", "reset"));

    expect(runCodexNew).toHaveBeenCalledOnce();
    expect(runCodexResume).toHaveBeenCalledOnce();
    expect(sendText).toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- --run test/runtime/service.test.ts`
Expected: FAIL because dispatcher/runtime modules do not exist

- [ ] **Step 3: Write minimal implementation**

```ts
export function createService(deps: ServiceDeps) {
  return {
    async handleInbound(message: InboundMessage): Promise<void> {
      const command = parseCommand(message.text);
      return await dispatchCommand({ message, command, ...deps });
    },
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- --run test/runtime/service.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/router/dispatcher.ts src/runtime/service.ts src/index.ts src/sessions/store.ts test/runtime/service.test.ts
git commit -m "feat: wire codex imessage service runtime"
```

### Task 10: Add stream/final reply chunking coverage and startup entrypoint verification

**Files:**
- Create: `src/router/replies.ts`
- Create: `test/router/replies.test.ts`
- Modify: `src/runtime/service.ts`
- Modify: `src/index.ts`

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it } from "vitest";
import { chunkReply } from "../../src/router/replies";

describe("chunkReply", () => {
  it("splits stream and final replies at configured message boundaries", () => {
    expect(chunkReply("abcdef", 2)).toEqual(["ab", "cd", "ef"]);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- --run test/router/replies.test.ts test/runtime/service.test.ts`
Expected: FAIL because reply chunking module does not exist yet

- [ ] **Step 3: Write minimal implementation**

```ts
export function chunkReply(text: string, size: number): string[] {
  const chunks: string[] = [];
  for (let index = 0; index < text.length; index += size) {
    chunks.push(text.slice(index, index + size));
  }
  return chunks;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- --run test/router/replies.test.ts test/runtime/service.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/router/replies.ts src/runtime/service.ts src/index.ts test/router/replies.test.ts test/runtime/service.test.ts
git commit -m "feat: add reply chunking and startup entrypoint"
```

## Chunk 4: Full Verification

### Task 11: Run the full project verification suite

**Files:**
- Verify: `package.json`
- Verify: `src/**/*.ts`
- Verify: `test/**/*.ts`

- [ ] **Step 1: Run the complete test suite**

Run: `npm test`
Expected: PASS with all Vitest tests green

- [ ] **Step 2: Run the TypeScript build**

Run: `npm run build`
Expected: PASS with `tsc` exit code 0

- [ ] **Step 3: Smoke-check the startup entrypoint**

Run: `node --import tsx src/index.ts --help`
Expected: PASS or controlled usage output with exit code 0

- [ ] **Step 4: Commit final implementation state**

```bash
git add package.json tsconfig.json vitest.config.ts .gitignore src test
git commit -m "feat: implement codex imessage bridge"
```

- [ ] **Step 5: Use @superpowers:verification-before-completion and @superpowers:finishing-a-development-branch**

Run fresh verification again before any completion claim, then follow the branch-finishing workflow.
