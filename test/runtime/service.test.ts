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
  it("uses a default chat session for ordinary messages and recreates it after reset", async () => {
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

    await service.handleInbound(inbound("chat_id:42", "build feature"));
    await service.handleInbound(inbound("chat_id:42", "continue"));
    await service.handleInbound(inbound("chat_id:42", "/reset"));
    await service.handleInbound(inbound("chat_id:42", "fresh start"));

    expect(runCodexNew).toHaveBeenCalledTimes(2);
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

    await service.handleInbound(inbound("chat_id:42", "/new build feature"));

    expect(sendText.mock.calls.map((call) => call[1])).toEqual([
      "starting new session",
      "ab",
      "cd",
      "ef",
    ]);
  });

  it("applies mode and chunk settings before the first session is created", async () => {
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
        replyMode: "final",
        streamChunkChars: 100,
      },
    });

    await service.handleInbound(inbound("chat_id:42", "/mode stream"));
    await service.handleInbound(inbound("chat_id:42", "/chunk 2"));
    await service.handleInbound(inbound("chat_id:42", "hello"));

    expect(runCodexNew).toHaveBeenCalledOnce();
    expect(sendText.mock.calls.map((call) => call[1])).toEqual([
      "reply mode set to stream",
      "stream chunk size set to 2",
      "ab",
      "cd",
      "ef",
    ]);
  });

  it("persists thinking mode across reset and includes thinking output when enabled", async () => {
    const sendText = vi
      .fn()
      .mockResolvedValue(undefined);
    const runCodexNew = vi
      .fn()
      .mockResolvedValueOnce({
        threadId: "thread-1",
        thinkingText: "plan first",
        visibleText: "done",
      })
      .mockResolvedValueOnce({
        threadId: "thread-2",
        thinkingText: "plan again",
        visibleText: "fresh",
      });
    const runCodexResume = vi.fn();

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

    await service.handleInbound(inbound("chat_id:42", "/thinking on"));
    await service.handleInbound(inbound("chat_id:42", "build feature"));
    await service.handleInbound(inbound("chat_id:42", "/reset"));
    await service.handleInbound(inbound("chat_id:42", "fresh start"));

    expect(runCodexNew).toHaveBeenCalledTimes(2);
    expect(sendText.mock.calls.map((call) => call[1])).toEqual([
      "thinking output enabled",
      "plan first",
      "done",
      "session reset",
      "plan again",
      "fresh",
    ]);
  });
});
