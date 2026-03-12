import { describe, expect, it } from "vitest";
import { chunkReply } from "../../src/router/replies";

describe("chunkReply", () => {
  it("splits stream and final replies at configured message boundaries", () => {
    expect(chunkReply("abcdef", 2)).toEqual(["ab", "cd", "ef"]);
  });
});
