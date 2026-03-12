import { describe, expect, it, vi } from "vitest";
import { createBridgeRuntime, formatCliUsage } from "../../src/runtime/bootstrap";

describe("createBridgeRuntime", () => {
  it("routes inbound rpc notifications into the service", async () => {
    const handleInbound = vi.fn().mockResolvedValue(undefined);
    let notificationHandler: ((message: { method: string; params?: unknown }) => void) | undefined;

    const client = {
      start: vi.fn().mockResolvedValue(undefined),
      request: vi.fn().mockResolvedValue({ subscription: 1 }),
    };

    const runtime = createBridgeRuntime({
      config: {
        imessage: { cliPath: "imsg", dbPath: "/tmp/chat.db" },
        service: { statePath: "/tmp/state.json" },
        codex: { bin: "codex", cwd: "/tmp/project", args: [] },
        reply: {
          defaultMode: "final",
          defaultStreamChunkChars: 100,
          maxMessageChars: 4000,
          sendStartNotice: true,
          longRunNoticeSeconds: 10,
        },
        logging: { level: "info" },
      },
      store: {
        load: vi.fn().mockResolvedValue(undefined),
        get: vi.fn(),
        upsert: vi.fn(),
        delete: vi.fn(),
      },
      serviceFactory: vi.fn(() => ({ handleInbound })),
      clientFactory: vi.fn((options) => {
        notificationHandler = options.onNotification;
        return client;
      }),
      sendText: vi.fn(),
      runCodexNew: vi.fn(),
      runCodexResume: vi.fn(),
    });

    await runtime.start();
    notificationHandler?.({
      method: "message",
      params: {
        message: { chat_id: 42, sender: "+15551234567", text: "new hello", is_from_me: false },
      },
    });

    expect(client.start).toHaveBeenCalledOnce();
    expect(client.request).toHaveBeenCalledWith("watch.subscribe", { attachments: false });
    expect(handleInbound).toHaveBeenCalledWith({
      chat: { chatKey: "chat_id:42", chatId: 42, chatGuid: undefined, chatIdentifier: undefined },
      sender: "+15551234567",
      text: "new hello",
      isFromMe: false,
    });
  });
});

describe("formatCliUsage", () => {
  it("prints a stable help message", () => {
    expect(formatCliUsage()).toContain("codex-imessage");
    expect(formatCliUsage()).toContain("--config");
  });
});

describe("createBridgeRuntime subscriptions", () => {
  it("subscribes to imessage watch notifications on startup", async () => {
    const client = {
      start: vi.fn().mockResolvedValue(undefined),
      request: vi.fn().mockResolvedValue({ subscription: 7 }),
    };

    const runtime = createBridgeRuntime({
      config: {
        imessage: { cliPath: "imsg", dbPath: "/tmp/chat.db" },
        service: { statePath: "/tmp/state.json" },
        codex: { bin: "codex", cwd: "/tmp/project", args: [] },
        reply: {
          defaultMode: "final",
          defaultStreamChunkChars: 100,
          maxMessageChars: 4000,
          sendStartNotice: true,
          longRunNoticeSeconds: 10,
        },
        logging: { level: "info" },
      },
      store: {
        load: vi.fn().mockResolvedValue(undefined),
        get: vi.fn(),
        upsert: vi.fn(),
        delete: vi.fn(),
      },
      clientFactory: vi.fn(() => client),
      sendText: vi.fn(),
      runCodexNew: vi.fn(),
      runCodexResume: vi.fn(),
    });

    await runtime.start();

    expect(client.request).toHaveBeenCalledWith("watch.subscribe", { attachments: false });
  });
});
