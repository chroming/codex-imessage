import { loadConfig } from "../config/load";
import type { AppConfig } from "../config/types";
import { IMessageRpcClient } from "../imessage/client";
import { parseNotification } from "../imessage/notification";
import { sendTextIMessage } from "../imessage/send";
import { runCodexNew, runCodexResume } from "../codex/runner";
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
  }) => { start(): Promise<void> };
  sendText?: (target: string, text: string) => Promise<void>;
  runCodexNew?: typeof runCodexNew;
  runCodexResume?: typeof runCodexResume;
}) {
  const store =
    params.store ??
    new SessionStore({
      statePath: params.config.service.statePath,
    });

  let service = params.serviceFactory?.({
    sendText:
      params.sendText ??
      (async (_target: string, _text: string) => {
        return;
      }),
    runCodexNew:
      params.runCodexNew ??
      (async ({ prompt, cwd }) =>
        await runCodexNew({
          prompt,
          cwd,
          codexBin: params.config.codex.bin,
          extraArgs: params.config.codex.args,
        })),
    runCodexResume:
      params.runCodexResume ??
      (async ({ sessionId, prompt, cwd }) =>
        await runCodexResume({
          sessionId,
          prompt,
          cwd,
          codexBin: params.config.codex.bin,
          extraArgs: params.config.codex.args,
        })),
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
      const parsed = parseNotification((message.params ?? {}) as { message?: unknown });
      if (!parsed || parsed.isFromMe) {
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
      runCodexNew:
        params.runCodexNew ??
        (async ({ prompt, cwd }) =>
          await runCodexNew({
            prompt,
            cwd,
            codexBin: params.config.codex.bin,
            extraArgs: params.config.codex.args,
          })),
      runCodexResume:
        params.runCodexResume ??
        (async ({ sessionId, prompt, cwd }) =>
          await runCodexResume({
            sessionId,
            prompt,
            cwd,
            codexBin: params.config.codex.bin,
            extraArgs: params.config.codex.args,
          })),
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
