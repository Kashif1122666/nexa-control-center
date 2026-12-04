import { checkProvider } from "@/lib/ai/health";
import { getProviderSummaries } from "@/lib/ai/registry";

/**
 * Real provider connection check from the command line.
 *
 *   npm run ai:check            # every configured real provider
 *   npm run ai:check gemini     # one provider
 *
 * Exits non-zero when any checked provider fails, so it is safe to use in CI or
 * a deploy step. It never prints a fabricated success.
 */
async function main(): Promise<void> {
  const requested = process.argv[2]?.trim() || undefined;

  const targets = requested
    ? [requested]
    : getProviderSummaries()
        .filter((provider) => provider.configured && provider.id !== "simulated")
        .map((provider) => provider.id);

  if (targets.length === 0) {
    console.error(
      "[ai] no real provider is configured. Set GEMINI_API_KEY (or another provider) first.",
    );
    process.exitCode = 1;
    return;
  }

  let failures = 0;

  for (const provider of targets) {
    const result = await checkProvider({ provider });

    if (result.ok) {
      console.info(
        `[ai] OK   ${result.provider}/${result.model} in ${result.latencyMs}ms ` +
          `(in=${result.inputTokens ?? "?"}, out=${result.outputTokens ?? "?"}) ` +
          `sample=${JSON.stringify(result.sample)}`,
      );
    } else {
      failures += 1;
      console.error(`[ai] FAIL ${result.provider ?? provider}: ${result.error}`);
    }
  }

  if (failures > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error("[ai] check failed", error);
  process.exitCode = 1;
});
