import { describe, expect, it, vi } from "vitest";
import { createService } from "../../src/runtime/service";
import type { ChatBinding } from "../../src/sessions/types";

function inbound(chatKey: string, text: string) {
  return {
    chat: { chatKey },
    sender: "+15551234567",
    text,
    isFromMe: false,
  };
}

function inMemoryStore() {
  const state = new Map<string, ChatBinding>();
  return {
    get(chatKey: string) {
      return state.get(chatKey);
    },
    async upsert(binding: ChatBinding) {
      state.set(binding.chatKey, binding);
    },
    async delete(chatKey: string) {
      state.delete(chatKey);
    },
  };
}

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
      defaults: {
        cwd: "/tmp/project",
        replyMode: "final",
        streamChunkChars: 100,
      },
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

  it("streams reply text in chunks when the chat mode is stream", async () => {
    const sendText = vi.fn();
    const runCodexNew = vi.fn().mockResolvedValue({ threadId: "thread-1", visibleText: "abcdef" });
    const runCodexResume = vi.fn();

    const service = createService({
      sendText,
      runCodexNew,
      runCodexResume,
      store: inMemoryStore(),
      defaults: {
        cwd: "/tmp/project",
        replyMode: "stream",
        streamChunkChars: 2,
      },
    });

    await service.handleInbound(inbound("chat_id:42", "new build feature"));

    expect(sendText.mock.calls.map((call) => call[1])).toEqual([
      "starting new session",
      "ab",
      "cd",
      "ef",
    ]);
  });
});
