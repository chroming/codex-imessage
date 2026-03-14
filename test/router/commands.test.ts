import { describe, expect, it } from "vitest";
import { parseCommand } from "../../src/router/commands";

describe("parseCommand", () => {
  it("parses slash lifecycle and preference commands", () => {
    expect(parseCommand("/new ship it")).toEqual({ kind: "new", prompt: "ship it" });
    expect(parseCommand("/reset")).toEqual({ kind: "reset" });
    expect(parseCommand("/status")).toEqual({ kind: "status" });
    expect(parseCommand("/mode stream")).toEqual({ kind: "mode", mode: "stream" });
    expect(parseCommand("/mode final")).toEqual({ kind: "mode", mode: "final" });
    expect(parseCommand("/chunk 120")).toEqual({ kind: "chunk", value: 120 });
    expect(parseCommand("/thinking on")).toEqual({ kind: "thinking", enabled: true });
    expect(parseCommand("/thinking off")).toEqual({ kind: "thinking", enabled: false });
  });

  it("keeps legacy bare commands working for compatibility", () => {
    expect(parseCommand("new ship it")).toEqual({ kind: "new", prompt: "ship it" });
    expect(parseCommand("reset")).toEqual({ kind: "reset" });
    expect(parseCommand("mode stream")).toEqual({ kind: "mode", mode: "stream" });
    expect(parseCommand("chunk 120")).toEqual({ kind: "chunk", value: 120 });
    expect(parseCommand("thinking on")).toEqual({ kind: "thinking", enabled: true });
    expect(parseCommand("thinking off")).toEqual({ kind: "thinking", enabled: false });
  });
});
