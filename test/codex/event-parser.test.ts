import { describe, expect, it } from "vitest";
import { consumeCodexEventLine, createCodexParseState } from "../../src/codex/event-parser";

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
