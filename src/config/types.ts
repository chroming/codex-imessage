import type { z } from "zod";
import type { ConfigSchema } from "./schema";

export type AppConfig = z.infer<typeof ConfigSchema>;

export type LoadConfigOptions = {
  path: string;
  exists?: (path: string) => Promise<boolean>;
  which?: (bin: string) => Promise<string | null>;
};
