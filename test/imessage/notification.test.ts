import { describe, expect, it } from "vitest";
import { parseNotification } from "../../src/imessage/notification";

describe("parseNotification", () => {
  it("accepts an inbound imessage notification payload", () => {
    const result = parseNotification({
      message: {
        chat_id: 42,
        sender: "+15551234567",
        text: "new fix this",
        is_from_me: false,
      },
    });

    expect(result?.chat.chatKey).toBe("chat_id:42");
  });
});
