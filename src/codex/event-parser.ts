import type { CodexParseState } from "./types";

type AgentMessageItem = {
  type: "agent_message";
  text: string;
};

type ReasoningItem = {
  type: "reasoning";
  text: string;
};

function isAgentMessage(value: unknown): value is AgentMessageItem {
  if (!value || typeof value !== "object") {
    return false;
  }
  const item = value as { type?: unknown; text?: unknown };
  return item.type === "agent_message" && typeof item.text === "string";
}

function isReasoningItem(value: unknown): value is ReasoningItem {
  if (!value || typeof value !== "object") {
    return false;
  }
  const item = value as { type?: unknown; text?: unknown };
  return item.type === "reasoning" && typeof item.text === "string";
}

export function createCodexParseState(): CodexParseState {
  return {
    thinkingText: "",
    visibleText: "",
  };
}

export function consumeCodexEventLine(state: CodexParseState, line: string): void {
  const parsed = JSON.parse(line) as {
    type?: unknown;
    thread_id?: unknown;
    item?: unknown;
  };

  if (parsed.type === "thread.started" && typeof parsed.thread_id === "string") {
    state.threadId = parsed.thread_id;
    return;
  }

  if (parsed.type === "item.completed" && isReasoningItem(parsed.item)) {
    state.thinkingText += parsed.item.text;
    return;
  }

  if (parsed.type === "item.completed" && isAgentMessage(parsed.item)) {
    state.visibleText += parsed.item.text;
  }
}
