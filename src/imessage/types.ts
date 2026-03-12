export type IMessagePayload = {
  chat_id?: number | null;
  chat_guid?: string | null;
  chat_identifier?: string | null;
  sender?: string | null;
  text?: string | null;
  is_from_me?: boolean | null;
};

export type IMessageNotification = {
  message?: IMessagePayload | null;
};

export type ParsedInboundMessage = {
  chat: {
    chatKey: string;
    chatId?: number;
    chatGuid?: string;
    chatIdentifier?: string;
  };
  sender: string;
  text: string;
  isFromMe: boolean;
};
