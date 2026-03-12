import { describe, expect, it, vi } from "vitest";
import { sendTextIMessage } from "../../src/imessage/send";

describe("sendTextIMessage", () => {
  it("uses the rpc client to send a text payload", async () => {
    const request = vi.fn().mockResolvedValue({ messageId: "m1" });
    const client = { request } as const;

    const result = await sendTextIMessage(client, "+15551234567", "hello");

    expect(request).toHaveBeenCalledWith("send", { text: "hello", to: "+15551234567" });
    expect(result).toEqual({ messageId: "m1" });
  });

  it("maps chat_id targets to the imessage rpc payload shape", async () => {
    const request = vi.fn().mockResolvedValue({ messageId: "m2" });
    const client = { request } as const;

    await sendTextIMessage(client, "chat_id:42", "hello");

    expect(request).toHaveBeenCalledWith("send", { text: "hello", chat_id: 42 });
  });
});
