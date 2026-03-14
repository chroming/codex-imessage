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
    thinkingText?: string;
    visibleText: string;
  }>;
  runCodexResume: (params: { sessionId: string; prompt: string; cwd: string }) => Promise<{
    threadId?: string;
    thinkingText?: string;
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

function createBinding(
  chatKey: string,
  deps: DispatcherDeps,
  existing?: ChatBinding,
): ChatBinding {
  const timestamp = nowIso();
  return {
    chatKey,
    cwd: existing?.cwd ?? deps.defaults.cwd,
    replyMode: existing?.replyMode ?? deps.defaults.replyMode,
    streamChunkChars: existing?.streamChunkChars ?? deps.defaults.streamChunkChars,
    includeThinking: existing?.includeThinking ?? false,
    createdAt: timestamp,
    updatedAt: timestamp,
    lastRunStatus: "idle",
  };
}

async function sendReplyText(
  deps: DispatcherDeps,
  binding: ChatBinding,
  chatKey: string,
  text: string,
): Promise<void> {
  if (!text) {
    return;
  }
  const chunks =
    binding.replyMode === "stream" ? chunkReply(text, binding.streamChunkChars) : [text];
  for (const chunk of chunks) {
    await deps.sendText(chatKey, chunk);
  }
}

async function sendCodexReply(
  deps: DispatcherDeps,
  binding: ChatBinding,
  chatKey: string,
  result: { thinkingText?: string; visibleText: string },
): Promise<void> {
  if (binding.includeThinking) {
    await sendReplyText(deps, binding, chatKey, result.thinkingText ?? "");
  }
  await sendReplyText(deps, binding, chatKey, result.visibleText);
}

async function queueNewSessionRun(params: {
  deps: DispatcherDeps;
  chatKey: string;
  prompt: string;
  binding: ChatBinding;
  announce: boolean;
}): Promise<void> {
  const { deps, chatKey, prompt, announce } = params;
  const provisional = params.binding;
  await deps.store.upsert(provisional);
  if (announce) {
    await deps.sendText(chatKey, "starting new session");
  }
  await deps.queue.enqueue(chatKey, async () => {
    const result = await deps.runCodexNew({
      prompt,
      cwd: provisional.cwd,
    });
    const finishedAt = nowIso();
    const nextBinding: ChatBinding = {
      ...provisional,
      codexSessionId: result.threadId,
      updatedAt: finishedAt,
      lastRunStatus: "succeeded",
      lastRunFinishedAt: finishedAt,
    };
    await deps.store.upsert(nextBinding);
    await sendCodexReply(deps, nextBinding, chatKey, result);
  });
}

async function handleCommand(message: ParsedInboundMessage, deps: DispatcherDeps): Promise<void> {
  const command = parseCommand(message.text);
  const chatKey = message.chat.chatKey;

  if (command.kind === "reset") {
    const binding = deps.store.get(chatKey);
    if (binding) {
      await deps.store.upsert(createBinding(chatKey, deps, binding));
    } else {
      await deps.store.delete(chatKey);
    }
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
    await deps.store.upsert({
      ...(binding ?? createBinding(chatKey, deps)),
      replyMode: command.mode,
      updatedAt: nowIso(),
    });
    await deps.sendText(chatKey, `reply mode set to ${command.mode}`);
    return;
  }

  if (command.kind === "chunk") {
    const binding = deps.store.get(chatKey);
    await deps.store.upsert({
      ...(binding ?? createBinding(chatKey, deps)),
      streamChunkChars: command.value,
      updatedAt: nowIso(),
    });
    await deps.sendText(chatKey, `stream chunk size set to ${command.value}`);
    return;
  }

  if (command.kind === "thinking") {
    const binding = deps.store.get(chatKey);
    await deps.store.upsert({
      ...(binding ?? createBinding(chatKey, deps)),
      includeThinking: command.enabled,
      updatedAt: nowIso(),
    });
    await deps.sendText(chatKey, `thinking output ${command.enabled ? "enabled" : "disabled"}`);
    return;
  }

  if (command.kind === "new") {
    await queueNewSessionRun({
      deps,
      chatKey,
      prompt: command.prompt,
      binding: createBinding(chatKey, deps, deps.store.get(chatKey)),
      announce: true,
    });
    return;
  }

  const binding = deps.store.get(chatKey);
  if (!binding?.codexSessionId) {
    await queueNewSessionRun({
      deps,
      chatKey,
      prompt: command.text,
      binding: createBinding(chatKey, deps, binding),
      announce: false,
    });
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
    await sendCodexReply(deps, binding, chatKey, result);
  });
}

export async function dispatchCommand(
  message: ParsedInboundMessage,
  deps: DispatcherDeps,
): Promise<void> {
  await handleCommand(message, deps);
}
