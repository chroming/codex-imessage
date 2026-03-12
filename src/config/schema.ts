import { z } from "zod";

export const ConfigSchema = z.object({
  imessage: z.object({
    cliPath: z.string().min(1).default("imsg"),
    dbPath: z.string().min(1),
  }),
  service: z.object({
    statePath: z.string().min(1),
  }),
  codex: z.object({
    bin: z.string().min(1).default("codex"),
    cwd: z.string().min(1),
    args: z.array(z.string()).default([]),
  }),
  reply: z.object({
    defaultMode: z.enum(["stream", "final"]).default("final"),
    defaultStreamChunkChars: z.number().int().min(50).max(2000).default(100),
    maxMessageChars: z.number().int().positive().default(4000),
    sendStartNotice: z.boolean().default(true),
    longRunNoticeSeconds: z.number().int().nonnegative().default(10),
  }),
  logging: z.object({
    level: z.enum(["debug", "info", "warn", "error"]).default("info"),
  }),
});
