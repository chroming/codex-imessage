import { describe, expect, it } from "vitest";
import { parseCommand } from "../../src/router/commands";

describe("parseCommand", () => {
  it("parses lifecycle and preference commands", () => {
    expect(parseCommand("new ship it")).toEqual({ kind: "new", prompt: "ship it" });
    expect(parseCommand("reset")).toEqual({ kind: "reset" });
    expect(parseCommand("mode stream")).toEqual({ kind: "mode", mode: "stream" });
    expect(parseCommand("chunk 120")).toEqual({ kind: "chunk", value: 120 });
  });
});
