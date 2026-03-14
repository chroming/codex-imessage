import type { ParsedInboundMessage } from "../imessage/types";
import { dispatchCommand } from "../router/dispatcher";
import { ChatQueueManager } from "../sessions/queue";
import type { ChatBinding, ReplyMode } from "../sessions/types";

type StoreLike = {
  get(chatKey: string): ChatBinding | undefined;
  upsert(binding: ChatBinding): Promise<void>;
  delete(chatKey: string): Promise<void>;
};

export function createService(params: {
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
  defaults: {
    cwd: string;
    replyMode: ReplyMode;
    streamChunkChars: number;
  };
}) {
  const queue = new ChatQueueManager();

  return {
    async handleInbound(message: ParsedInboundMessage): Promise<void> {
      await dispatchCommand(message, {
        ...params,
        queue,
      });
    },
  };
}
