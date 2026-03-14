import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, describe, expect, it } from "vitest";
import { SessionStore } from "../../src/sessions/store";

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

describe("SessionStore", () => {
  it("persists chat bindings and preferences", async () => {
    const dir = await mkdtemp(join(tmpdir(), "codex-imessage-store-"));
    tempDirs.push(dir);
    const statePath = join(dir, "state.json");

    const store = new SessionStore({ statePath });

    await store.upsert({
      chatKey: "chat_id:42",
      codexSessionId: "thread-1",
      cwd: "/tmp/project",
      replyMode: "stream",
      streamChunkChars: 120,
      includeThinking: true,
      createdAt: "2026-03-13T00:00:00.000Z",
      updatedAt: "2026-03-13T00:00:00.000Z",
    });

    const reloaded = new SessionStore({ statePath });
    await reloaded.load();

    expect(reloaded.get("chat_id:42")?.codexSessionId).toBe("thread-1");
  });
});
