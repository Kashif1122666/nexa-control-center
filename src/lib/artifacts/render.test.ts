import { describe, expect, it } from "vitest";

import { extractJsonObject } from "@/lib/artifacts/generate";
import {
  escapeHtml,
  renderBusinessCard,
  renderWebsite,
  safeHref,
} from "@/lib/artifacts/render";
import type { BusinessCardSpec, WebsiteSpec } from "@/lib/artifacts/schema";

const card: BusinessCardSpec = {
  fullName: "Ava Chen",
  jobTitle: "Founder",
  company: "Northwind Studio",
  tagline: "Editorial design for considered brands",
  email: "ava@northwind.example",
  phone: "+1 555 0142",
  website: "https://northwind.example",
  location: "Portland, OR",
  about: "We help independent brands look as good as they are.",
  links: [{ label: "LinkedIn", url: "https://linkedin.com/in/ava" }],
  accentColor: "#10b981",
  backgroundColor: "#0b0b0e",
  textColor: "#f4f4f5",
};

const website: WebsiteSpec = {
  brandName: "Northwind Studio",
  tagline: "Design & retail",
  heroHeadline: "A clearer storefront for a careful brand",
  heroSubtext: "We design and build calm, fast websites for independent shops.",
  primaryCtaLabel: "Start a project",
  primaryCtaUrl: "#contact",
  sections: [
    { heading: "About", body: "We are a small studio.\n\nWe work in the open." },
  ],
  services: [{ title: "Web design", description: "Responsive marketing sites." }],
  testimonials: [],
  contactEmail: "hello@northwind.example",
  contactPhone: "",
  contactAddress: "Portland, OR",
  contactCtaLabel: "Email us",
  contactCtaUrl: "mailto:hello@northwind.example",
  footerNote: "Independent studio since 2019.",
  accentColor: "#2563eb",
  backgroundColor: "#0b0b0e",
  textColor: "#f4f4f5",
};

describe("artifact rendering", () => {
  it("escapes HTML in every text field", () => {
    expect(escapeHtml('<img src=x onerror="alert(1)">')).toBe(
      "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;",
    );
  });

  it("only allows safe URL schemes", () => {
    expect(safeHref("https://example.com")).toBe("https://example.com");
    expect(safeHref("mailto:a@b.com")).toBe("mailto:a@b.com");
    expect(safeHref("a@b.com")).toBe("mailto:a@b.com");
    expect(safeHref("+1 555 0100")).toBe("tel:+15550100");
    expect(safeHref("#contact")).toBe("#contact");
    expect(safeHref("javascript:alert(1)")).toBeNull();
    expect(safeHref("data:text/html,<script>alert(1)</script>")).toBeNull();
  });

  it("renders a self-contained business card with a vCard download", () => {
    const html = renderBusinessCard(card);

    expect(html).toContain("Ava Chen");
    expect(html).toContain("Northwind Studio");
    expect(html).toContain("data:text/vcard;charset=utf-8;base64,");
    expect(html).toContain("mailto:ava@northwind.example");
    expect(html).not.toContain("<script");
    expect(html).toContain("<!doctype html>");
  });

  it("does not let injected markup become elements", () => {
    const html = renderBusinessCard({
      ...card,
      fullName: '<script>alert("x")</script>',
      about: "<img src=x onerror=alert(1)>",
    });

    expect(html).not.toContain("<script>alert");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;script&gt;");
  });

  it("renders a one-page website with sections and services", () => {
    const html = renderWebsite(website);

    expect(html).toContain("A clearer storefront for a careful brand");
    expect(html).toContain("Web design");
    expect(html).toContain("Independent studio since 2019.");
    expect(html).not.toContain("<script");
  });

  it("drops a javascript: call-to-action", () => {
    const html = renderWebsite({
      ...website,
      primaryCtaLabel: "Click",
      primaryCtaUrl: "javascript:alert(1)",
      contactCtaLabel: "",
      contactCtaUrl: "",
    });

    expect(html).not.toContain("javascript:");
  });
});

describe("artifact JSON extraction", () => {
  it("parses plain JSON", () => {
    expect(extractJsonObject('{"a":1}')).toEqual({ a: 1 });
  });

  it("parses fenced JSON with surrounding prose", () => {
    expect(extractJsonObject('Here you go:\n```json\n{"a":2}\n```\n')).toEqual({
      a: 2,
    });
  });

  it("rejects a response without JSON", () => {
    expect(() => extractJsonObject("Sorry, I cannot do that.")).toThrow(
      /did not contain a JSON object/i,
    );
  });
});
