import type { PageData, PlatformKey, Priority, TechCategories } from "./types";

export const H1_MIN_LEN = 20;
export const H1_MAX_LEN = 70;

export const REC_PRIORITY: Record<string, Priority> = {
  no_title: "critical",
  no_desc: "critical",
  no_h1: "critical",
  no_https: "critical",
  noindex: "critical",
  title_short: "high",
  multiple_h1: "high",
  imgs_no_alt: "high",
  title_long: "medium",
  desc_short: "medium",
  h1_short: "medium",
  no_canonical: "medium",
  no_og_image: "medium",
  no_schema: "medium",
  desc_long: "low",
  h1_long: "low",
};

export const PRI_ORDER: Record<Priority, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

/**
 * Recursively extracts all JSON-LD @type values, including nested @graph arrays
 * (used by Yoast SEO, Rank Math, Shopify, etc.).
 */
export function collectSchemaTypes(data: unknown, out: Set<string>): void {
  if (!data) return;
  if (Array.isArray(data)) {
    data.forEach((d) => collectSchemaTypes(d, out));
    return;
  }
  if (typeof data !== "object") return;
  const obj = data as Record<string, unknown>;
  const t = obj["@type"];
  if (t) {
    if (Array.isArray(t)) {
      t.forEach((x) => {
        if (x) out.add(String(x));
      });
    } else {
      out.add(String(t));
    }
  }
  if (obj["@graph"]) {
    collectSchemaTypes(obj["@graph"], out);
  }
}

export interface ScoreInput {
  title: string;
  desc: string;
  canonical: string;
  robots: string;
  h1Count: number;
  firstH1?: string;
  og_title: string;
  og_desc: string;
  og_image: string;
  og_url: string;
  tw_card: string;
  tw_title: string;
  tw_desc: string;
  schemaCount: number;
  isHttps: boolean;
}

export function isIndexable(robots: string): boolean {
  return !robots || !robots.toLowerCase().includes("noindex");
}

/**
 * Single source of truth for SEO score (0–100) across Popup, Background, and Site Audit.
 */
export function calculateSeoScore(d: ScoreInput): number {
  let s = 0;
  const titleLen = d.title ? d.title.length : 0;
  const descLen = d.desc ? d.desc.length : 0;

  if (d.title && titleLen >= 30 && titleLen <= 65) s += 18;
  else if (d.title) s += 9;

  if (d.desc && descLen >= 80 && descLen <= 165) s += 15;
  else if (d.desc) s += 7;

  if (d.h1Count === 1) {
    if (d.firstH1 === undefined) {
      s += 12;
    } else {
      const h1Len = d.firstH1.trim().length;
      s += h1Len >= H1_MIN_LEN && h1Len <= H1_MAX_LEN ? 12 : 9;
    }
  } else if (d.h1Count > 0) {
    s += 6;
  }

  if (d.canonical) s += 8;
  if (isIndexable(d.robots)) s += 5;

  if (d.og_title) s += 5;
  if (d.og_desc) s += 4;
  if (d.og_image) s += 5;
  if (d.og_url) s += 2;

  if (d.tw_card) s += 4;
  if (d.tw_title) s += 3;
  if (d.tw_desc) s += 3;

  if (d.schemaCount > 0) s += 12;
  if (d.isHttps) s += 4;

  return Math.min(100, s);
}

/**
 * Returns the ordered list of recommendation keys for a page.
 */
export function buildRecKeys(d: PageData): string[] {
  const r: string[] = [];
  if (!d.title) r.push("no_title");
  else if (d.title.length < 30) r.push("title_short");
  else if (d.title.length > 65) r.push("title_long");

  if (!d.desc) r.push("no_desc");
  else if (d.desc.length < 80) r.push("desc_short");
  else if (d.desc.length > 165) r.push("desc_long");

  if (!d.h1s || d.h1s.length === 0) r.push("no_h1");
  else if (d.h1s.length > 1) r.push("multiple_h1");
  else if (d.h1s[0].length < H1_MIN_LEN) r.push("h1_short");
  else if (d.h1s[0].length > H1_MAX_LEN) r.push("h1_long");

  if (!isIndexable(d.robots)) r.push("noindex");
  if (!d.canonical) r.push("no_canonical");
  if (!d.security?.isHttps) r.push("no_https");
  if (!d.og_image) r.push("no_og_image");
  if (!d.schemaTypes || d.schemaTypes.length === 0) r.push("no_schema");
  if (d.images && d.images.sinAlt > 0) r.push("imgs_no_alt");

  return r.sort(
    (a, b) => PRI_ORDER[REC_PRIORITY[a] || "low"] - PRI_ORDER[REC_PRIORITY[b] || "low"]
  );
}

export function countProblems(d: PageData): number {
  return buildRecKeys(d).length;
}

export function detectPlatform(t: TechCategories): PlatformKey {
  const cms = (t.cms || []).map((x) => x.name.toLowerCase());
  const fr = (t.frameworks || []).map((x) => x.name.toLowerCase());

  if (cms.some((c) => c.includes("wordpress"))) return "wordpress";
  if (cms.some((c) => c.includes("shopify"))) return "shopify";
  if (cms.some((c) => c.includes("wix"))) return "wix";
  if (cms.some((c) => c.includes("squarespace"))) return "squarespace";
  if (cms.some((c) => c.includes("webflow"))) return "webflow";
  if (cms.some((c) => c.includes("astro")) || fr.some((f) => f.includes("astro"))) return "astro";
  if (cms.some((c) => c.includes("next.js")) || fr.some((f) => f.includes("next.js"))) return "next";
  if (cms.some((c) => c.includes("nuxt")) || fr.some((f) => f.includes("nuxt"))) return "nuxt";
  if (cms.some((c) => c.includes("gatsby"))) return "gatsby";
  if (cms.some((c) => c.includes("prestashop"))) return "prestashop";
  if (cms.some((c) => c.includes("magento"))) return "magento";
  if (fr.some((c) => c.includes("svelte"))) return "svelte";
  if (fr.some((c) => c.includes("react"))) return "react";
  if (fr.some((c) => c.includes("vue"))) return "vue";
  if (fr.some((c) => c.includes("angular"))) return "angular";
  return "generic";
}

export function platformLabel(p: PlatformKey, lang: "es" | "en" = "es"): string {
  const map: Record<PlatformKey, string> = {
    wordpress: "WordPress",
    shopify: "Shopify",
    wix: "Wix",
    squarespace: "Squarespace",
    webflow: "Webflow",
    astro: "Astro",
    next: "Next.js",
    nuxt: "Nuxt.js",
    gatsby: "Gatsby",
    prestashop: "PrestaShop",
    magento: "Magento",
    react: "React",
    vue: "Vue.js",
    angular: "Angular",
    svelte: "Svelte",
    generic: lang === "en" ? "Custom code" : "Código personalizado",
  };
  return map[p] || (lang === "en" ? "Custom code" : "Código personalizado");
}
