import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { ConfigSchema } from "./schema";
import type { AppConfig, LoadConfigOptions } from "./types";
import { fileExists } from "../utils/fs";

async function resolveBinary(bin: string): Promise<string | null> {
  const pathValue = process.env.PATH ?? "";
  for (const part of pathValue.split(":")) {
    const candidate = resolve(part || ".", bin);
    if (await fileExists(candidate)) {
      return candidate;
    }
  }
  return null;
}

export async function loadConfig(options: LoadConfigOptions): Promise<AppConfig> {
  const raw = await readFile(options.path, "utf8");
  const parsed = ConfigSchema.parse(JSON.parse(raw));
  const exists = options.exists ?? fileExists;
  const which = options.which ?? resolveBinary;

  const requiredPaths = [parsed.imessage.dbPath, parsed.codex.cwd];
  for (const path of requiredPaths) {
    if (!(await exists(path))) {
      throw new Error(`required path does not exist: ${path}`);
    }
  }

  if (!(await which(parsed.imessage.cliPath))) {
    throw new Error(`required binary not found: ${parsed.imessage.cliPath}`);
  }
  if (!(await which(parsed.codex.bin))) {
    throw new Error(`required binary not found: ${parsed.codex.bin}`);
  }

  return parsed;
}
