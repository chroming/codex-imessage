import type {
  IMessageNotification,
  IMessagePayload,
  ParsedInboundMessage,
} from "./types";

export function resolveChatKey(message: IMessagePayload): string {
  if (typeof message.chat_id === "number") {
    return `chat_id:${message.chat_id}`;
  }
  if (message.chat_guid?.trim()) {
    return `chat_guid:${message.chat_guid.trim()}`;
  }
  if (message.chat_identifier?.trim()) {
    return `chat_identifier:${message.chat_identifier.trim()}`;
  }
  throw new Error("missing chat identifier");
}

export function parseNotification(raw: IMessageNotification): ParsedInboundMessage | null {
  const message = raw.message;
  if (!message) {
    return null;
  }
  const sender = message.sender?.trim();
  const text = message.text?.trim();
  if (!sender || !text) {
    return null;
  }

  return {
    chat: {
      chatKey: resolveChatKey(message),
      chatId: typeof message.chat_id === "number" ? message.chat_id : undefined,
      chatGuid: message.chat_guid?.trim() || undefined,
      chatIdentifier: message.chat_identifier?.trim() || undefined,
    },
    sender,
    text,
    isFromMe: Boolean(message.is_from_me),
  };
}
