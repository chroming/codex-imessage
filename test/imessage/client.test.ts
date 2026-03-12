import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { IMessageRpcClient } from "../../src/imessage/client";

class FakeChildProcess extends EventEmitter {
  readonly stdout = new PassThrough();
  readonly stderr = new PassThrough();
  readonly stdin = new PassThrough();

  emitStdoutLine(line: string): void {
    this.stdout.write(`${line}\n`);
  }
}

describe("IMessageRpcClient", () => {
  it("writes JSON-RPC requests and resolves responses", async () => {
    const child = new FakeChildProcess();
    const client = new IMessageRpcClient({ spawn: vi.fn(() => child), cliPath: "imsg" });

    await client.start();
    const request = client.request("send", { text: "hello", to: "+15551234567" });

    child.emitStdoutLine("{\"id\":1,\"result\":{\"messageId\":\"m1\"}}");

    await expect(request).resolves.toEqual({ messageId: "m1" });
  });

  it("forwards rpc notifications to the provided callback", async () => {
    const child = new FakeChildProcess();
    const onNotification = vi.fn();
    const client = new IMessageRpcClient({
      spawn: vi.fn(() => child),
      cliPath: "imsg",
      onNotification,
    });

    await client.start();
    child.emitStdoutLine("{\"method\":\"message\",\"params\":{\"message\":{\"chat_id\":42}}}");

    expect(onNotification).toHaveBeenCalledWith({
      method: "message",
      params: { message: { chat_id: 42 } },
    });
  });
});
