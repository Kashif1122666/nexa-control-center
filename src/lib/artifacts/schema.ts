import { z } from "zod";

/**
 * Structured specs for generated web deliverables.
 *
 * The AI is asked for JSON matching one of these schemas, then the server renders
 * deterministic, escaped HTML from the validated result. We never execute model
 * output as raw HTML, which keeps generated sites free of injected scripts.
 */

const shortText = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) => z.string().trim().max(max).optional().default("");
const hexColor = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Use a 6-digit hex colour")
  .optional()
  .default("#2563eb");

const optionalEmail = z.string().trim().max(200).optional().default("");
const optionalPhone = z.string().trim().max(60).optional().default("");
const optionalUrl = z.string().trim().max(300).optional().default("");

export const businessCardSpecSchema = z.object({
  fullName: shortText(80),
  jobTitle: shortText(120),
  company: shortText(120),
  tagline: optionalText(160),
  email: optionalEmail,
  phone: optionalPhone,
  website: optionalUrl,
  location: optionalText(160),
  about: optionalText(700),
  links: z
    .array(
      z.object({
        label: shortText(40),
        url: z.string().trim().min(1).max(300),
      }),
    )
    .max(6)
    .optional()
    .default([]),
  accentColor: hexColor,
  backgroundColor: hexColor.optional().default("#0b0b0e"),
  textColor: hexColor.optional().default("#f4f4f5"),
});

export type BusinessCardSpec = z.infer<typeof businessCardSpecSchema>;

export const websiteSpecSchema = z.object({
  brandName: shortText(80),
  tagline: optionalText(160),
  heroHeadline: shortText(160),
  heroSubtext: z.string().trim().min(1).max(700),
  primaryCtaLabel: optionalText(40),
  primaryCtaUrl: optionalUrl,
  sections: z
    .array(
      z.object({
        heading: shortText(100),
        body: z.string().trim().min(1).max(1500),
      }),
    )
    .min(1)
    .max(6),
  services: z
    .array(
      z.object({
        title: shortText(80),
        description: z.string().trim().min(1).max(400),
      }),
    )
    .max(8)
    .optional()
    .default([]),
  testimonials: z
    .array(
      z.object({
        quote: z.string().trim().min(1).max(400),
        author: shortText(80),
      }),
    )
    .max(4)
    .optional()
    .default([]),
  contactEmail: optionalEmail,
  contactPhone: optionalPhone,
  contactAddress: optionalText(200),
  contactCtaLabel: optionalText(40),
  contactCtaUrl: optionalUrl,
  footerNote: optionalText(200),
  accentColor: hexColor,
  backgroundColor: hexColor.optional().default("#0b0b0e"),
  textColor: hexColor.optional().default("#f4f4f5"),
});

export type WebsiteSpec = z.infer<typeof websiteSpecSchema>;
