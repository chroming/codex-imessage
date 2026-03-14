export type ReplyMode = "stream" | "final";

export type ChatBinding = {
  chatKey: string;
  codexSessionId?: string;
  cwd: string;
  replyMode: ReplyMode;
  streamChunkChars: number;
  includeThinking: boolean;
  createdAt: string;
  updatedAt: string;
  lastRunStatus?: "idle" | "running" | "succeeded" | "failed";
  lastRunStartedAt?: string;
  lastRunFinishedAt?: string;
};

export type SessionState = {
  chats: Record<string, ChatBinding>;
};
