import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { runCodexNew } from "../../src/codex/runner";

class FakeChildProcess extends EventEmitter {
  readonly stdout = new PassThrough();
  readonly stderr = new PassThrough();
  readonly stdin = new PassThrough();

  emitStdoutLine(line: string): void {
    this.stdout.write(`${line}\n`);
  }
}

describe("runCodexNew", () => {
  it("spawns codex exec in the configured cwd and returns the discovered thread id and parsed texts", async () => {
    const child = new FakeChildProcess();
    const spawn = vi.fn(() => child);

    const runPromise = runCodexNew({
      prompt: "build it",
      cwd: "/tmp/project",
      codexBin: "codex",
      extraArgs: [],
      spawn,
    });

    child.emitStdoutLine("{\"type\":\"thread.started\",\"thread_id\":\"thread-1\"}");
    child.emitStdoutLine(
      "{\"type\":\"item.completed\",\"item\":{\"type\":\"reasoning\",\"text\":\"Plan first\"}}",
    );
    child.emitStdoutLine(
      "{\"type\":\"item.completed\",\"item\":{\"type\":\"agent_message\",\"text\":\"Done\"}}",
    );
    child.emitStdoutLine("{\"type\":\"turn.completed\"}");
    child.emit("close", 0);

    const result = await runPromise;

    expect(spawn).toHaveBeenCalledWith(
      "codex",
      ["exec", "--json", "build it"],
      expect.objectContaining({ cwd: "/tmp/project" }),
    );
    expect(result.threadId).toBe("thread-1");
    expect(result.thinkingText).toBe("Plan first");
    expect(result.visibleText).toBe("Done");
  });
});
