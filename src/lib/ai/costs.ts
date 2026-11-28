/**
 * Approximate public list prices in USD per million tokens. These are estimates
 * used for cost reporting, not billing. Unknown models return null rather than a
 * fabricated number.
 */
const PRICES: Array<{
  match: RegExp;
  input: number;
  output: number;
}> = [
  { match: /^gpt-4\.1-mini/i, input: 0.4, output: 1.6 },
  { match: /^gpt-4\.1(?!-mini)/i, input: 2.0, output: 8.0 },
  { match: /^gpt-4o-mini/i, input: 0.15, output: 0.6 },
  { match: /^gpt-4o(?!-mini)/i, input: 2.5, output: 10.0 },
  { match: /^o4-mini/i, input: 1.1, output: 4.4 },
  { match: /^claude-sonnet-4/i, input: 3.0, output: 15.0 },
  { match: /^claude-3-7-sonnet/i, input: 3.0, output: 15.0 },
  { match: /^claude-3-5-haiku/i, input: 0.8, output: 4.0 },
  { match: /^gemini-2\.5-flash/i, input: 0.3, output: 2.5 },
  { match: /^gemini-2\.5-pro/i, input: 1.25, output: 10.0 },
  { match: /^gemini-2\.0-flash/i, input: 0.1, output: 0.4 },
];

export function estimateCostUsd(
  model: string,
  inputTokens: number | null,
  outputTokens: number | null,
): number | null {
  if (inputTokens === null && outputTokens === null) return null;

  const price = PRICES.find((entry) => entry.match.test(model));
  if (!price) return null;

  const inputCost = ((inputTokens ?? 0) / 1_000_000) * price.input;
  const outputCost = ((outputTokens ?? 0) / 1_000_000) * price.output;
  return Number((inputCost + outputCost).toFixed(6));
}
