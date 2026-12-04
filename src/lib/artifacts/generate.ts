import { ZodError } from "zod";

import { completeWithAgent } from "@/lib/ai/gateway";
import type { AgentModelConfig, ChatMessage } from "@/lib/ai/types";
import { GatewayError } from "@/lib/ai/types";
import { renderArtifact } from "@/lib/artifacts/render";
import {
  businessCardSpecSchema,
  websiteSpecSchema,
  type BusinessCardSpec,
  type WebsiteSpec,
} from "@/lib/artifacts/schema";
import { ApiError } from "@/lib/http";
import type { ArtifactKind } from "@/types/domain";

export type GeneratedArtifact = {
  kind: ArtifactKind;
  title: string;
  spec: BusinessCardSpec | WebsiteSpec;
  html: string;
  provider: string;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
};

const SYSTEM_PROMPT = `You are a senior designer and copywriter at an AI digital services agency.
You always answer with a single valid JSON object and nothing else: no markdown, no code fences, no commentary.
Use only facts from the brief. Never invent testimonials, statistics, awards or client names. If a value is unknown, return an empty string.`;

const BUSINESS_CARD_SHAPE = `{
  "fullName": "Person name",
  "jobTitle": "Role or title",
  "company": "Company name",
  "tagline": "One short line, may be empty",
  "email": "email@example.com or empty",
  "phone": "+1 555 0100 or empty",
  "website": "https://example.com or empty",
  "location": "City, Country or empty",
  "about": "Two or three sentences, may be empty",
  "links": [{ "label": "LinkedIn", "url": "https://..." }],
  "accentColor": "#2563eb",
  "backgroundColor": "#0b0b0e",
  "textColor": "#f4f4f5"
}`;

const WEBSITE_SHAPE = `{
  "brandName": "Brand name",
  "tagline": "Short eyebrow line or empty",
  "heroHeadline": "Clear headline under 16 words",
  "heroSubtext": "One or two supporting sentences",
  "primaryCtaLabel": "Start a project or empty",
  "primaryCtaUrl": "https://... or #contact or empty",
  "sections": [{ "heading": "About", "body": "One or two paragraphs separated by a blank line" }],
  "services": [{ "title": "Service", "description": "One or two sentences" }],
  "testimonials": [],
  "contactEmail": "email@example.com or empty",
  "contactPhone": "+1 555 0100 or empty",
  "contactAddress": "Address or empty",
  "contactCtaLabel": "Email us or empty",
  "contactCtaUrl": "mailto:... or https://... or empty",
  "footerNote": "Short footer line or empty",
  "accentColor": "#2563eb",
  "backgroundColor": "#0b0b0e",
  "textColor": "#f4f4f5"
}`;

function buildPrompt(kind: ArtifactKind, title: string, brief: string): string {
  if (kind === "business_card") {
    return `Create a polished digital business card for this brief.

Return JSON with exactly this shape:
${BUSINESS_CARD_SHAPE}

Rules:
- Pick a professional accentColor that suits the brand; keep backgroundColor and textColor high-contrast.
- Keep the about text concise and factual.
- Only include links that appear in the brief.

Title: ${title}
Brief:
${brief}`;
  }

  return `Create a focused one-page marketing website for this brief.

Return JSON with exactly this shape:
${WEBSITE_SHAPE}

Rules:
- Write 2 to 4 sections (for example About, Approach, Why us). Do not repeat the hero copy.
- Include 3 to 6 services only if the brief implies them.
- Leave testimonials as an empty array unless the brief contains real ones.
- The primary call to action should point at "#contact" unless the brief gives a real URL.
- Pick a professional accentColor and keep text/background high-contrast.

Title: ${title}
Brief:
${brief}`;
}

/** Extract the first JSON object from a model response, tolerating code fences. */
export function extractJsonObject(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end <= start) {
    throw new Error("The response did not contain a JSON object.");
  }

  try {
    return JSON.parse(candidate.slice(start, end + 1)) as unknown;
  } catch {
    throw new Error("The response contained malformed JSON.");
  }
}

function describeError(error: unknown): string {
  if (error instanceof ZodError) {
    return error.issues
      .slice(0, 6)
      .map((issue) => `${issue.path.join(".") || "spec"}: ${issue.message}`)
      .join("; ");
  }
  if (error instanceof Error) return error.message;
  return "Unknown validation error.";
}

/**
 * Ask the configured agent model for a structured artifact spec, validate it and
 * render escaped HTML. One repair attempt is made if the first answer is not
 * valid; a second failure is reported honestly instead of storing broken output.
 */
export async function generateArtifactDraft(input: {
  kind: ArtifactKind;
  title: string;
  brief: string;
  agentConfig: AgentModelConfig;
}): Promise<GeneratedArtifact> {
  const schema =
    input.kind === "business_card" ? businessCardSpecSchema : websiteSpecSchema;

  const messages: ChatMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: buildPrompt(input.kind, input.title, input.brief) },
  ];

  let lastError = "The model did not return a valid spec.";

  for (let attempt = 0; attempt < 2; attempt += 1) {
    let result;
    try {
      result = await completeWithAgent(input.agentConfig, messages, {
        maxTokens: 2400,
        timeoutMs: 90_000,
      });
    } catch (error) {
      if (error instanceof GatewayError) {
        throw new ApiError(502, "ARTIFACT_GENERATION_FAILED", error.message);
      }
      throw error;
    }

    try {
      const spec = schema.parse(extractJsonObject(result.text));
      const html = renderArtifact(input.kind, spec);

      return {
        kind: input.kind,
        title: input.title,
        spec,
        html,
        provider: result.provider,
        model: result.model,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
      };
    } catch (error) {
      lastError = describeError(error);
      messages.push({ role: "assistant", content: result.text.slice(0, 4000) });
      messages.push({
        role: "user",
        content: `That output was not valid: ${lastError}. Return only the corrected JSON object, with no other text.`,
      });
    }
  }

  throw new ApiError(
    502,
    "ARTIFACT_SPEC_INVALID",
    `The model did not return a valid ${input.kind.replaceAll("_", " ")}. ${lastError}`,
  );
}
