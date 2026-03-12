function buildTargetPayload(to: string): Record<string, unknown> {
  if (to.startsWith("chat_id:")) {
    return { chat_id: Number(to.slice("chat_id:".length)) };
  }
  if (to.startsWith("chat_guid:")) {
    return { chat_guid: to.slice("chat_guid:".length) };
  }
  if (to.startsWith("chat_identifier:")) {
    return { chat_identifier: to.slice("chat_identifier:".length) };
  }
  return { to };
}

export async function sendTextIMessage(
  client: {
    request<T>(method: string, params: Record<string, unknown>): Promise<T>;
  },
  to: string,
  text: string,
): Promise<{ messageId: string }> {
  return await client.request("send", { text, ...buildTargetPayload(to) });
}
