import { parseCommand } from "./commands";
import { chunkReply } from "./replies";
import { ChatQueueManager } from "../sessions/queue";
import type { ParsedInboundMessage } from "../imessage/types";
import type { ChatBinding, ReplyMode } from "../sessions/types";

type StoreLike = {
  get(chatKey: string): ChatBinding | undefined;
  upsert(binding: ChatBinding): Promise<void>;
  delete(chatKey: string): Promise<void>;
};

type DispatcherDeps = {
  sendText: (target: string, text: string) => Promise<void> | void;
  runCodexNew: (params: { prompt: string; cwd: string }) => Promise<{
    threadId?: string;
    visibleText: string;
  }>;
  runCodexResume: (params: { sessionId: string; prompt: string; cwd: string }) => Promise<{
    threadId?: string;
    visibleText: string;
  }>;
  store: StoreLike;
  queue: ChatQueueManager;
  defaults: {
    cwd: string;
    replyMode: ReplyMode;
    streamChunkChars: number;
  };
};

function nowIso(): string {
  return new Date().toISOString();
}

async function sendVisibleReply(
  deps: DispatcherDeps,
  binding: ChatBinding,
  chatKey: string,
  text: string,
): Promise<void> {
  const chunks =
    binding.replyMode === "stream" ? chunkReply(text, binding.streamChunkChars) : [text];
  for (const chunk of chunks) {
    await deps.sendText(chatKey, chunk);
  }
}

async function handleCommand(message: ParsedInboundMessage, deps: DispatcherDeps): Promise<void> {
  const command = parseCommand(message.text);
  const chatKey = message.chat.chatKey;

  if (command.kind === "reset") {
    await deps.store.delete(chatKey);
    await deps.sendText(chatKey, "session reset");
    return;
  }

  if (command.kind === "status") {
    const binding = deps.store.get(chatKey);
    await deps.sendText(chatKey, binding ? `active session: ${binding.codexSessionId ?? "pending"}` : "no active session");
    return;
  }

  if (command.kind === "mode") {
    const binding = deps.store.get(chatKey);
    if (!binding) {
      await deps.sendText(chatKey, "current chat has no active session; send 'new <task>'");
      return;
    }
    await deps.store.upsert({
      ...binding,
      replyMode: command.mode,
      updatedAt: nowIso(),
    });
    await deps.sendText(chatKey, `reply mode set to ${command.mode}`);
    return;
  }

  if (command.kind === "chunk") {
    const binding = deps.store.get(chatKey);
    if (!binding) {
      await deps.sendText(chatKey, "current chat has no active session; send 'new <task>'");
      return;
    }
    await deps.store.upsert({
      ...binding,
      streamChunkChars: command.value,
      updatedAt: nowIso(),
    });
    await deps.sendText(chatKey, `stream chunk size set to ${command.value}`);
    return;
  }

  if (command.kind === "new") {
    const createdAt = nowIso();
    const provisional: ChatBinding = {
      chatKey,
      cwd: deps.defaults.cwd,
      replyMode: deps.defaults.replyMode,
      streamChunkChars: deps.defaults.streamChunkChars,
      createdAt,
      updatedAt: createdAt,
      lastRunStatus: "idle",
    };
    await deps.store.upsert(provisional);
    await deps.sendText(chatKey, "starting new session");
    await deps.queue.enqueue(chatKey, async () => {
      const result = await deps.runCodexNew({
        prompt: command.prompt,
        cwd: provisional.cwd,
      });
      await deps.store.upsert({
        ...provisional,
        codexSessionId: result.threadId,
        updatedAt: nowIso(),
        lastRunStatus: "succeeded",
        lastRunFinishedAt: nowIso(),
      });
      await sendVisibleReply(
        deps,
        {
          ...provisional,
          codexSessionId: result.threadId,
        },
        chatKey,
        result.visibleText,
      );
    });
    return;
  }

  const binding = deps.store.get(chatKey);
  if (!binding?.codexSessionId) {
    await deps.sendText(chatKey, "current chat has no active session; send 'new <task>'");
    return;
  }
  await deps.queue.enqueue(chatKey, async () => {
    const result = await deps.runCodexResume({
      sessionId: binding.codexSessionId!,
      prompt: command.text,
      cwd: binding.cwd,
    });
    await deps.store.upsert({
      ...binding,
      updatedAt: nowIso(),
      lastRunStatus: "succeeded",
      lastRunFinishedAt: nowIso(),
    });
    await sendVisibleReply(deps, binding, chatKey, result.visibleText);
  });
}

export async function dispatchCommand(
  message: ParsedInboundMessage,
  deps: DispatcherDeps,
): Promise<void> {
  await handleCommand(message, deps);
}
