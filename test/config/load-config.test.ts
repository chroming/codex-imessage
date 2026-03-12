import { describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config/load";

describe("loadConfig", () => {
  it("parses a minimal config and validates required paths", async () => {
    const config = await loadConfig({
      path: "test/fixtures/config/minimal.json",
      exists: async () => true,
      which: async (bin: string) => `/usr/local/bin/${bin}`,
    });

    expect(config.codex.bin).toBe("codex");
    expect(config.reply.defaultMode).toBe("final");
  });
});
