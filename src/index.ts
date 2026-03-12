import { resolve } from "node:path";
import { formatCliUsage, startBridgeFromConfig } from "./runtime/bootstrap";

export function resolveConfigPath(argv: string[]): string {
  const index = argv.indexOf("--config");
  if (index >= 0 && argv[index + 1]) {
    return resolve(argv[index + 1]);
  }
  return resolve("config/config.json");
}

export async function main(argv = process.argv.slice(2)): Promise<void> {
  if (argv.includes("--help") || argv.includes("-h")) {
    console.log(formatCliUsage());
    return;
  }
  await startBridgeFromConfig(resolveConfigPath(argv));
}

if (import.meta.url === new URL(process.argv[1], "file:").href) {
  void main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    process.exitCode = 1;
  });
}
