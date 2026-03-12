import { describe, expect, it } from "vitest";
import { ChatQueueManager } from "../../src/sessions/queue";

describe("ChatQueueManager", () => {
  it("runs jobs for the same chat serially", async () => {
    const events: string[] = [];
    const queue = new ChatQueueManager();

    await Promise.all([
      queue.enqueue("chat_id:42", async () => {
        events.push("a:start");
        await Promise.resolve();
        events.push("a:end");
      }),
      queue.enqueue("chat_id:42", async () => {
        events.push("b:start");
        events.push("b:end");
      }),
    ]);

    expect(events).toEqual(["a:start", "a:end", "b:start", "b:end"]);
  });
});
