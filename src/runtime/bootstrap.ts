import { loadConfig } from "../config/load";
import type { AppConfig } from "../config/types";
import { IMessageRpcClient } from "../imessage/client";
import { parseNotification } from "../imessage/notification";
import { sendTextIMessage } from "../imessage/send";
import { runCodexNew as executeCodexNew, runCodexResume as executeCodexResume } from "../codex/runner";
import { createService } from "./service";
import { SessionStore } from "../sessions/store";

type StoreLike = {
  load(): Promise<void>;
  get(chatKey: string): unknown;
  upsert(binding: unknown): Promise<void>;
  delete(chatKey: string): Promise<void>;
};

export function formatCliUsage(): string {
  return [
    "codex-imessage",
    "",
    "Usage:",
    "  node --import tsx src/index.ts --config <path>",
    "  node --import tsx src/index.ts --help",
  ].join("\n");
}

export function createBridgeRuntime(params: {
  config: AppConfig;
  store?: StoreLike;
  serviceFactory?: typeof createService;
  clientFactory?: (options: {
    cliPath: string;
    dbPath: string;
    onNotification: (message: { method: string; params?: unknown }) => void;
  }) => {
    start(): Promise<void>;
    request(method: string, params: Record<string, unknown>): Promise<unknown>;
    stop?(): Promise<void>;
    waitForClose?(): Promise<void>;
  };
  sendText?: (target: string, text: string) => Promise<void>;
  runCodexNew?: (params: { prompt: string; cwd: string }) => Promise<{
    threadId?: string;
    thinkingText?: string;
    visibleText: string;
  }>;
  runCodexResume?: (params: {
    sessionId: string;
    prompt: string;
    cwd: string;
  }) => Promise<{
    threadId?: string;
    thinkingText?: string;
    visibleText: string;
  }>;
}) {
  type CodexNewInput = { prompt: string; cwd: string };
  type CodexResumeInput = { sessionId: string; prompt: string; cwd: string };
  type ServiceLike = ReturnType<typeof createService>;

  const store =
    params.store ??
    new SessionStore({
      statePath: params.config.service.statePath,
    });

  const runCodexNew =
    params.runCodexNew ??
    (async ({ prompt, cwd }: CodexNewInput) =>
      await executeCodexNew({
        prompt,
        cwd,
        codexBin: params.config.codex.bin,
        extraArgs: params.config.codex.args,
      }));

  const runCodexResume =
    params.runCodexResume ??
    (async ({ sessionId, prompt, cwd }: CodexResumeInput) =>
      await executeCodexResume({
        sessionId,
        prompt,
        cwd,
        codexBin: params.config.codex.bin,
        extraArgs: params.config.codex.args,
      }));

  let service: ServiceLike | undefined;

  service = params.serviceFactory?.({
    sendText:
      params.sendText ??
      (async (_target: string, _text: string) => {
        return;
      }),
    runCodexNew,
    runCodexResume,
    store: store as never,
    defaults: {
      cwd: params.config.codex.cwd,
      replyMode: params.config.reply.defaultMode,
      streamChunkChars: params.config.reply.defaultStreamChunkChars,
    },
  });

  const client = (params.clientFactory ?? ((options) => new IMessageRpcClient(options)))({
    cliPath: params.config.imessage.cliPath,
    dbPath: params.config.imessage.dbPath,
    onNotification: (message) => {
      if (message.method !== "message") {
        return;
      }
      const parsed = parseNotification((message.params ?? {}) as never);
      if (!parsed || parsed.isFromMe || !service) {
        return;
      }
      void service.handleInbound(parsed);
    },
  });

  if (!service) {
    service = createService({
      sendText:
        params.sendText ??
        (async (target: string, text: string) => {
          await sendTextIMessage(client as never, target, text);
        }),
      runCodexNew,
      runCodexResume,
      store: store as never,
      defaults: {
        cwd: params.config.codex.cwd,
        replyMode: params.config.reply.defaultMode,
        streamChunkChars: params.config.reply.defaultStreamChunkChars,
      },
    });
  }

  return {
    async start(): Promise<void> {
      await store.load();
      await client.start();
      await client.request("watch.subscribe", {
        attachments: false,
      });
    },
  };
}

export async function startBridgeFromConfig(configPath: string): Promise<void> {
  const config = await loadConfig({ path: configPath });
  const runtime = createBridgeRuntime({
    config,
  });
  await runtime.start();
}
