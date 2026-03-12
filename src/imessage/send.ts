export async function sendTextIMessage(
  client: {
    request<T>(method: string, params: Record<string, unknown>): Promise<T>;
  },
  to: string,
  text: string,
): Promise<{ messageId: string }> {
  return await client.request("send", { text, to });
}
