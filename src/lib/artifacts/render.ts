import type { ArtifactKind } from "@/types/domain";
import type { BusinessCardSpec, WebsiteSpec } from "@/lib/artifacts/schema";

/**
 * Deterministic HTML renderers for generated artifacts.
 *
 * Model output is treated as untrusted text: every value is escaped and URLs are
 * restricted to http(s), mailto and tel before they reach an href. The generated
 * page contains no scripts, so a generated site cannot run JavaScript on our
 * origin even without the additional sandbox headers used by the serving route.
 */

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Only allow schemes that cannot execute script. */
export function safeHref(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (/^(https?:\/\/|mailto:|tel:)/i.test(value)) return value;
  if (/^#[a-zA-Z0-9_-]+$/.test(value)) return value;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return `mailto:${value}`;
  if (/^[+()0-9.\-\s]{6,}$/.test(value)) return `tel:${value.replace(/[^0-9+]/g, "")}`;
  return null;
}

function link(label: string, href: string | null): string {
  if (!href) return "";
  return `<a href="${escapeHtml(href)}" rel="noopener noreferrer">${escapeHtml(label)}</a>`;
}

function vcardValue(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function toVcardDataUri(spec: BusinessCardSpec): string {
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `FN:${vcardValue(spec.fullName)}`,
    `N:${vcardValue(spec.fullName)};;;;`,
    `ORG:${vcardValue(spec.company)}`,
    `TITLE:${vcardValue(spec.jobTitle)}`,
    spec.phone ? `TEL;TYPE=CELL:${vcardValue(spec.phone)}` : "",
    spec.email ? `EMAIL:${vcardValue(spec.email)}` : "",
    spec.website ? `URL:${vcardValue(spec.website)}` : "",
    spec.location ? `ADR:;;${vcardValue(spec.location)};;;;` : "",
    spec.tagline ? `NOTE:${vcardValue(spec.tagline)}` : "",
    "END:VCARD",
  ].filter(Boolean);

  const base64 = Buffer.from(lines.join("\r\n"), "utf8").toString("base64");
  return `data:text/vcard;charset=utf-8;base64,${base64}`;
}

function monogram(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function shell(title: string, css: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>${escapeHtml(title)}</title>
<style>${css}</style>
</head>
<body>
${body}
</body>
</html>`;
}

export function renderBusinessCard(spec: BusinessCardSpec): string {
  const contacts = [
    spec.email ? link(spec.email, safeHref(spec.email)) : "",
    spec.phone ? link(spec.phone, `tel:${spec.phone.replace(/[^0-9+]/g, "")}`) : "",
    spec.website ? link(spec.website.replace(/^https?:\/\//i, ""), safeHref(spec.website)) : "",
    spec.location ? `<span>${escapeHtml(spec.location)}</span>` : "",
    ...spec.links.map((entry) => link(entry.label, safeHref(entry.url))),
  ]
    .filter(Boolean)
    .join("");

  const css = `
:root{color-scheme:dark;--accent:${spec.accentColor};--bg:${spec.backgroundColor};--fg:${spec.textColor};}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:28px;background:var(--bg);color:var(--fg);
font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;line-height:1.5}
.card{position:relative;width:100%;max-width:460px;overflow:hidden;border-radius:22px;padding:32px;
background:color-mix(in srgb,var(--fg) 6%,var(--bg));border:1px solid color-mix(in srgb,var(--fg) 16%,transparent);
box-shadow:0 24px 60px -20px color-mix(in srgb,var(--accent) 45%,transparent)}
.card::before{content:"";position:absolute;inset:0 0 auto;height:5px;background:var(--accent)}
header{display:flex;align-items:center;gap:16px}
.monogram{display:grid;place-items:center;width:62px;height:62px;border-radius:18px;flex:none;
background:color-mix(in srgb,var(--accent) 22%,transparent);border:1px solid color-mix(in srgb,var(--accent) 55%,transparent);
font-size:22px;font-weight:700;letter-spacing:.04em;color:var(--accent)}
h1{margin:0;font-size:24px;line-height:1.2;letter-spacing:-.02em}
.role{margin:4px 0 0;font-size:14px;opacity:.75}
.company{margin:2px 0 0;font-size:13px;font-weight:600;color:var(--accent)}
.tagline{margin:22px 0 0;font-size:15px;opacity:.85}
.about{margin:14px 0 0;font-size:14px;opacity:.7}
.contact{list-style:none;display:flex;flex-wrap:wrap;gap:8px 16px;margin:22px 0 0;padding:18px 0 0;
border-top:1px solid color-mix(in srgb,var(--fg) 14%,transparent);font-size:13px}
.contact a{color:var(--fg);text-decoration:none;opacity:.85}
.contact a:hover{color:var(--accent);opacity:1}
.contact span{opacity:.7}
.btn{display:inline-flex;align-items:center;justify-content:center;margin-top:24px;padding:11px 18px;border-radius:12px;
background:var(--accent);color:#fff;font-size:14px;font-weight:600;text-decoration:none}
.btn:hover{filter:brightness(1.08)}
@media (max-width:420px){.card{padding:24px}h1{font-size:21px}.monogram{width:54px;height:54px}}
`;

  const body = `<main>
  <article class="card">
    <header>
      <div class="monogram" aria-hidden="true">${escapeHtml(monogram(spec.fullName))}</div>
      <div>
        <h1>${escapeHtml(spec.fullName)}</h1>
        <p class="role">${escapeHtml(spec.jobTitle)}</p>
        <p class="company">${escapeHtml(spec.company)}</p>
      </div>
    </header>
    ${spec.tagline ? `<p class="tagline">${escapeHtml(spec.tagline)}</p>` : ""}
    ${spec.about ? `<p class="about">${escapeHtml(spec.about)}</p>` : ""}
    ${contacts ? `<ul class="contact">${contacts}</ul>` : ""}
    <a class="btn" download="${escapeHtml(`${spec.fullName.replace(/\s+/g, "-").toLowerCase()}.vcf`)}"
      href="${toVcardDataUri(spec)}">Save contact</a>
  </article>
</main>`;

  return shell(`${spec.fullName} — ${spec.company}`, css, body);
}

function paragraphs(value: string): string {
  return value
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => `<p>${escapeHtml(part)}</p>`)
    .join("");
}

export function renderWebsite(spec: WebsiteSpec): string {
  const headerLinks = [
    ...spec.sections.map((section, index) => ({
      href: `#section-${index + 1}`,
      label: section.heading,
    })),
    ...(spec.services.length > 0 ? [{ href: "#services", label: "Services" }] : []),
    ...(spec.contactEmail || spec.contactPhone || spec.contactAddress
      ? [{ href: "#contact", label: "Contact" }]
      : []),
  ];

  const cta = spec.primaryCtaLabel && safeHref(spec.primaryCtaUrl || "");

  const css = `
:root{color-scheme:dark;--accent:${spec.accentColor};--bg:${spec.backgroundColor};--fg:${spec.textColor};}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--fg);line-height:1.65;
font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
a{color:inherit}
.wrap{width:min(1080px,100% - 40px);margin-inline:auto}
.site-header{position:sticky;top:0;z-index:10;backdrop-filter:blur(14px);
background:color-mix(in srgb,var(--bg) 82%,transparent);border-bottom:1px solid color-mix(in srgb,var(--fg) 12%,transparent)}
.site-header .wrap{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 0}
.brand{font-weight:700;letter-spacing:-.01em}
nav{display:flex;flex-wrap:wrap;gap:18px;font-size:14px;opacity:.8}
nav a{text-decoration:none}
nav a:hover{color:var(--accent);opacity:1}
.hero{padding:clamp(64px,12vw,132px) 0 clamp(48px,8vw,88px);
background:radial-gradient(60% 80% at 70% 0%,color-mix(in srgb,var(--accent) 24%,transparent),transparent 70%)}
.eyebrow{margin:0 0 16px;font-size:13px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--accent)}
h1{margin:0;font-size:clamp(38px,7vw,68px);line-height:1.05;letter-spacing:-.035em;max-width:20ch}
.lead{margin:22px 0 0;font-size:clamp(16px,2.2vw,20px);opacity:.8;max-width:60ch}
.cta{display:inline-flex;align-items:center;margin-top:32px;padding:13px 24px;border-radius:14px;
background:var(--accent);color:#fff;font-weight:600;text-decoration:none}
.cta:hover{filter:brightness(1.08)}
section{padding:clamp(52px,8vw,84px) 0;border-top:1px solid color-mix(in srgb,var(--fg) 10%,transparent)}
h2{margin:0 0 18px;font-size:clamp(26px,4vw,38px);line-height:1.15;letter-spacing:-.02em}
.prose{max-width:72ch;opacity:.82}
.prose p{margin:0 0 14px}
.grid{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));margin-top:28px}
.tile{padding:22px;border-radius:18px;background:color-mix(in srgb,var(--fg) 5%,var(--bg));
border:1px solid color-mix(in srgb,var(--fg) 13%,transparent)}
.tile h3{margin:0 0 8px;font-size:17px}
.tile p{margin:0;font-size:14px;opacity:.78}
.quote{margin:0;padding:24px;border-left:3px solid var(--accent);border-radius:0 16px 16px 0;
background:color-mix(in srgb,var(--fg) 4%,var(--bg))}
.quote p{margin:0;font-size:16px;opacity:.88}
.quote footer{margin-top:12px;font-size:13px;opacity:.6}
.contact-grid{display:grid;gap:10px;margin-top:22px;font-size:16px}
.contact-grid a{color:var(--accent);text-decoration:none}
footer.site-footer{padding:32px 0;border-top:1px solid color-mix(in srgb,var(--fg) 12%,transparent);
font-size:13px;opacity:.6;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
@media (max-width:560px){nav{display:none}.site-header .wrap{padding:14px 0}}
`;

  const body = `<header class="site-header">
  <div class="wrap">
    <span class="brand">${escapeHtml(spec.brandName)}</span>
    <nav>${headerLinks
      .map((entry) => `<a href="${entry.href}">${escapeHtml(entry.label)}</a>`)
      .join("")}</nav>
  </div>
</header>
<main>
  <section class="hero">
    <div class="wrap">
      ${spec.tagline ? `<p class="eyebrow">${escapeHtml(spec.tagline)}</p>` : ""}
      <h1>${escapeHtml(spec.heroHeadline)}</h1>
      <p class="lead">${escapeHtml(spec.heroSubtext)}</p>
      ${cta ? `<a class="cta" href="${escapeHtml(cta)}">${escapeHtml(spec.primaryCtaLabel)}</a>` : ""}
    </div>
  </section>
${spec.sections
  .map(
    (section, index) => `  <section id="section-${index + 1}">
    <div class="wrap">
      <h2>${escapeHtml(section.heading)}</h2>
      <div class="prose">${paragraphs(section.body)}</div>
    </div>
  </section>`,
  )
  .join("\n")}
${
  spec.services.length > 0
    ? `  <section id="services">
    <div class="wrap">
      <h2>Services</h2>
      <div class="grid">${spec.services
        .map(
          (service) =>
            `<article class="tile"><h3>${escapeHtml(service.title)}</h3><p>${escapeHtml(service.description)}</p></article>`,
        )
        .join("")}</div>
    </div>
  </section>`
    : ""
}
${
  spec.testimonials.length > 0
    ? `  <section>
    <div class="wrap">
      <h2>What clients say</h2>
      <div class="grid">${spec.testimonials
        .map(
          (entry) =>
            `<blockquote class="quote"><p>“${escapeHtml(entry.quote)}”</p><footer>— ${escapeHtml(entry.author)}</footer></blockquote>`,
        )
        .join("")}</div>
    </div>
  </section>`
    : ""
}
${
  spec.contactEmail || spec.contactPhone || spec.contactAddress || spec.contactCtaLabel
    ? `  <section id="contact">
    <div class="wrap">
      <h2>Get in touch</h2>
      <p class="prose">Tell us about your project and we will reply with a clear next step.</p>
      <div class="contact-grid">
        ${spec.contactEmail ? link(spec.contactEmail, safeHref(spec.contactEmail)) : ""}
        ${spec.contactPhone ? link(spec.contactPhone, `tel:${spec.contactPhone.replace(/[^0-9+]/g, "")}`) : ""}
        ${spec.contactAddress ? `<span>${escapeHtml(spec.contactAddress)}</span>` : ""}
      </div>
      ${
        spec.contactCtaLabel && safeHref(spec.contactCtaUrl || "")
          ? `<a class="cta" href="${escapeHtml(safeHref(spec.contactCtaUrl || "")!)}">${escapeHtml(spec.contactCtaLabel)}</a>`
          : ""
      }
    </div>
  </section>`
    : ""
}
</main>
<footer class="site-footer">
  <div class="wrap">
    <span>© ${new Date().getFullYear()} ${escapeHtml(spec.brandName)}</span>
    <span>${escapeHtml(spec.footerNote || "")}</span>
  </div>
</footer>`;

  return shell(`${spec.brandName} — ${spec.heroHeadline}`, css, body);
}

export function renderArtifact(kind: ArtifactKind, spec: unknown): string {
  if (kind === "business_card") {
    return renderBusinessCard(spec as BusinessCardSpec);
  }
  return renderWebsite(spec as WebsiteSpec);
}
