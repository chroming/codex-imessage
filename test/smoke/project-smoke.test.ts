import { describe, expect, it } from "vitest";
import { fileExists } from "../../src/utils/fs";

describe("project bootstrap", () => {
  it("can resolve a file existence check", async () => {
    await expect(fileExists(__filename)).resolves.toBe(true);
  });
});
