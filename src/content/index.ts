import { collectSchemaTypes } from "../shared/scoring";
import { detectTechnologies } from "../shared/tech-detector";
import type {
  AccessibilityAudit,
  ColorSwatch,
  FontInfo,
  LinkItem,
  MediaImageItem,
  PageData,
  SecurityHeadersData,
  TechDetectionSignals,
  TransferBreakdown,
} from "../shared/types";

declare global {
  interface Window {
    __waContentLoaded?: boolean;
  }
}

// Idempotency guard: prevent duplicate listeners when re-injected
if (!window.__waContentLoaded) {
  window.__waContentLoaded = true;

  chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
    if (request?.action === "analyze") {
      const timeout = setTimeout(() => {
        sendResponse({ success: false, error: "timeout" });
      }, 8000);
      try {
        const data = extractPageData(request.globals || {}, request.headers || {});
        clearTimeout(timeout);
        sendResponse({ success: true, data });
      } catch (e) {
        clearTimeout(timeout);
        sendResponse({
          success: false,
          error: e instanceof Error ? e.message : String(e),
        });
      }
      return true;
    }

    return false;
  });
}

function extractPageData(
  globals: Record<string, string | boolean>,
  headers: Record<string, string>
): PageData {
  const getMeta = (name: string): string => {
    const el =
      document.querySelector(`meta[name="${name}" i]`) ||
      document.querySelector(`meta[property="${name}" i]`);
    return el ? (el.getAttribute("content") || "").trim() : "";
  };

  // ── SEO ──────────────────────────────────────────────
  const title = document.title?.trim() || "";
  const desc = getMeta("description");
  const canonical =
    document.querySelector('link[rel="canonical" i]')?.getAttribute("href")?.trim() || "";
  const robots = getMeta("robots");

  const h1elements = [...document.querySelectorAll("h1")];
  const h1s = h1elements.map((e) => (e.textContent || "").trim()).filter(Boolean);

  const headingsDetail = {
    h1: h1elements.map((e) => {
      const txt = (e.textContent || "").trim();
      return { text: txt, chars: txt.length, classes: e.className || "" };
    }),
    h2: [...document.querySelectorAll("h2")].slice(0, 12).map((e) => {
      const txt = (e.textContent || "").trim();
      return { text: txt.substring(0, 80), chars: txt.length };
    }),
    h3: [...document.querySelectorAll("h3")].slice(0, 10).map((e) => {
      const txt = (e.textContent || "").trim();
      return { text: txt.substring(0, 80), chars: txt.length };
    }),
  };

  const h2count = document.querySelectorAll("h2").length;
  const h3count = document.querySelectorAll("h3").length;

  const og_title = getMeta("og:title");
  const og_desc = getMeta("og:description");
  const og_image = getMeta("og:image");
  const og_url = getMeta("og:url");
  const tw_card = getMeta("twitter:card");
  const tw_title = getMeta("twitter:title");
  const tw_desc = getMeta("twitter:description");

  // ── SCHEMA (with full @graph support) ────────────────
  const schemaScripts = [...document.querySelectorAll('script[type="application/ld+json"]')];
  const schemaData: unknown[] = [];
  const schemaTypeSet = new Set<string>();
  for (const s of schemaScripts) {
    try {
      const parsed = JSON.parse(s.textContent || "");
      schemaData.push(parsed);
      collectSchemaTypes(parsed, schemaTypeSet);
    } catch {
      // ignore invalid JSON-LD block
    }
  }
  const schemaTypes = [...schemaTypeSet];

  // ── IMAGES ───────────────────────────────────────────
  const imgs = [...document.querySelectorAll("img")];
  const imgTotal = imgs.length;
  const missingAltImgs = imgs.filter((i) => i.getAttribute("alt") === null);
  const emptyAltImgs = imgs.filter((i) => {
    const a = i.getAttribute("alt");
    return a !== null && a.trim() === "";
  });
  const imgsSinAlt = missingAltImgs.slice(0, 12).map((i) => ({
    src: (i.currentSrc || i.getAttribute("src") || "").substring(0, 100),
    width: i.naturalWidth || i.width || 0,
    height: i.naturalHeight || i.height || 0,
  }));
  const imgWebp = imgs.filter((i) => {
    const src = (i.currentSrc || i.getAttribute("src") || "").toLowerCase();
    return src.includes(".webp") || src.includes(".avif") || src.includes("fm=webp");
  }).length;
  const imgLazy = imgs.filter((i) => i.getAttribute("loading") === "lazy").length;
  const missingDimensions = imgs.filter(
    (i) => !i.getAttribute("width") || !i.getAttribute("height")
  ).length;

  // ── CONTENT ──────────────────────────────────────────
  const bodyText = document.body?.innerText || "";
  const wordCount = bodyText
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 2).length;

  // ── LINKS (accurate total + capped preview list) ─────
  const pageUrl = window.location.href;
  const base = new URL(pageUrl);
  const seen = new Set<string>();
  const links: LinkItem[] = [];
  let linksInternalTotal = 0;
  let linksExternalTotal = 0;

  for (const a of document.querySelectorAll("a[href]")) {
    const href = a.getAttribute("href") || "";
    if (
      !href ||
      href.startsWith("#") ||
      href.startsWith("mailto:") ||
      href.startsWith("tel:") ||
      href.startsWith("javascript:")
    ) {
      continue;
    }
    let full: string;
    try {
      full = new URL(href, pageUrl).href;
    } catch {
      continue;
    }
    if (seen.has(full)) continue;
    seen.add(full);
    const internal = full.startsWith(base.origin);
    if (internal) linksInternalTotal++;
    else linksExternalTotal++;
    if (links.length < 100) {
      links.push({
        url: internal ? full.replace(base.origin, "") || "/" : full,
        fullUrl: full,
        type: internal ? "interno" : "externo",
        rel: (a.getAttribute("rel") || "").trim(),
        text: (a.textContent || "").trim().slice(0, 60),
      });
    }
  }

  // ── SECURITY & I18N ──────────────────────────────────
  const isHttps = pageUrl.startsWith("https://");
  const linkHrefs = [...document.querySelectorAll("a[href]")]
    .map((a) => `${a.getAttribute("href") || ""} ${a.textContent || ""}`.toLowerCase())
    .join(" ");
  const hasCookiePolicy =
    linkHrefs.includes("cookie") ||
    Boolean(
      document.querySelector(
        '[id*="cookie" i], [class*="cookie" i], [id*="consent" i], [class*="gdpr" i]'
      )
    );
  const hasPrivacy =
    linkHrefs.includes("privacy") ||
    linkHrefs.includes("privacidad") ||
    linkHrefs.includes("aviso-legal");
  const hasViewport = Boolean(document.querySelector('meta[name="viewport" i]'));
  const hasFavicon = Boolean(
    document.querySelector('link[rel*="icon" i]')
  );
  const htmlLang = document.documentElement.getAttribute("lang")?.trim() || "";
  const hasHreflang = Boolean(document.querySelector('link[rel="alternate"][hreflang]'));

  // ── PERFORMANCE & CORE WEB VITALS ────────────────────
  let ttfb = 0;
  let domContentLoaded = 0;
  let loadTime = 0;
  let resourceCount = 0;
  let fcp: number | undefined;
  let lcp: number | undefined;
  let cls: number | undefined;
  let transferBytes: TransferBreakdown | undefined;
  try {
    const nav = performance.getEntriesByType("navigation")[0] as
      | PerformanceNavigationTiming
      | undefined;
    if (nav) {
      ttfb = Math.max(0, Math.round(nav.responseStart - nav.requestStart));
      domContentLoaded = Math.max(0, Math.round(nav.domContentLoadedEventEnd));
      loadTime = Math.max(0, Math.round(nav.loadEventEnd));
    }
    const fcpEntry = performance.getEntriesByName("first-contentful-paint")[0];
    if (fcpEntry) fcp = Math.round(fcpEntry.startTime);

    const lcpEntries = performance.getEntriesByType("largest-contentful-paint");
    if (lcpEntries.length) {
      lcp = Math.round(lcpEntries[lcpEntries.length - 1].startTime);
    }

    const lsEntries = performance.getEntriesByType("layout-shift") as Array<
      PerformanceEntry & { value?: number; hadRecentInput?: boolean }
    >;
    if (lsEntries.length) {
      const totalCls = lsEntries.reduce((acc, e) => acc + (e.hadRecentInput ? 0 : e.value || 0), 0);
      cls = Math.round(totalCls * 1000) / 1000;
    }

    const resEntries = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
    resourceCount = resEntries.length;
    const tb: TransferBreakdown = { total: 0, js: 0, css: 0, img: 0, font: 0, other: 0 };
    for (const r of resEntries) {
      const sz = r.transferSize || r.encodedBodySize || 0;
      if (sz <= 0) continue;
      tb.total += sz;
      const name = r.name.toLowerCase();
      if (r.initiatorType === "script" || /\.m?js(\?|$)/.test(name)) tb.js += sz;
      else if (r.initiatorType === "css" || r.initiatorType === "link" && /\.css(\?|$)/.test(name)) tb.css += sz;
      else if (r.initiatorType === "img" || r.initiatorType === "image" || /\.(jpe?g|png|webp|avif|gif|svg)(\?|$)/.test(name)) tb.img += sz;
      else if (/\.(woff2?|ttf|otf|eot)(\?|$)/.test(name)) tb.font += sz;
      else tb.other += sz;
    }
    if (tb.total > 0) transferBytes = tb;
  } catch {
    // ignore
  }

  // ── TECHNOLOGY SIGNALS (accurate, zero body-text scanning) ──
  const stylesheets = [...document.querySelectorAll('link[rel="stylesheet"]')]
    .map((l) => l.getAttribute("href") || "")
    .filter(Boolean);
  const scripts = [...document.querySelectorAll("script[src]")]
    .map((s) => s.getAttribute("src") || "")
    .filter(Boolean);
  const resourceUrls = (() => {
    try {
      return (performance.getEntriesByType("resource") as PerformanceResourceTiming[])
        .map((r) => r.name)
        .slice(0, 300);
    } catch {
      return [];
    }
  })();

  const allAssetUrls = [...stylesheets, ...scripts, ...resourceUrls];
  const wpThemePaths = [
    ...new Set(
      allAssetUrls
        .map((u) => (/\/wp-content\/themes\/([^/?#'"]+)/i.exec(u) || [])[1])
        .filter((x): x is string => Boolean(x))
    ),
  ];
  const wpPluginPaths = [
    ...new Set(
      allAssetUrls
        .map((u) => (/\/wp-content\/plugins\/([^/?#'"]+)/i.exec(u) || [])[1])
        .filter((x): x is string => Boolean(x))
    ),
  ];

  let inlineScriptHints = "";
  try {
    inlineScriptHints = [...document.querySelectorAll("script:not([src])")]
      .slice(0, 15)
      .map((s) => (s.textContent || "").substring(0, 800))
      .join("\n");
  } catch {
    inlineScriptHints = "";
  }

  // Check CSS custom properties on :root for Tailwind / Bootstrap
  let hasTailwindCssVar = false;
  let hasBootstrapCssVar = false;
  try {
    const cs = getComputedStyle(document.documentElement);
    hasTailwindCssVar =
      cs.getPropertyValue("--tw-ring-color") !== "" ||
      cs.getPropertyValue("--tw-shadow") !== "" ||
      cs.getPropertyValue("--tw-translate-x") !== "";
    hasBootstrapCssVar =
      cs.getPropertyValue("--bs-primary") !== "" ||
      cs.getPropertyValue("--bs-body-font-family") !== "";
  } catch {
    // ignore
  }

  const headHtml = (document.head?.innerHTML || "").toLowerCase();
  const ngEl = document.querySelector("[ng-version]");
  const domSignals: Record<string, string | boolean> = {
    ngVersion: ngEl?.getAttribute("ng-version") || false,
    nextData: Boolean(document.getElementById("__NEXT_DATA__")),
    nuxtRoot: Boolean(document.getElementById("__nuxt") || document.getElementById("__layout")),
    gatsbyRoot: Boolean(document.getElementById("___gatsby")),
    reactRoot: Boolean(document.querySelector("[data-reactroot]")),
    reactFiber: Boolean(
      document.getElementById("root") &&
        Object.keys(document.getElementById("root") || {}).some((k) => k.startsWith("__react"))
    ),
    vueAttr: Boolean(document.querySelector("[data-v-app]") || headHtml.includes("data-v-")),
    astroAttr: Boolean(document.querySelector("astro-island") || headHtml.includes("data-astro-cid")),
    svelteClass: headHtml.includes("svelte-"),
    alpineAttr: Boolean(document.querySelector("[x-data]")),
    htmxAttr: Boolean(document.querySelector("[hx-get], [hx-post], [hx-swap]")),
    livewireAttr: Boolean(document.querySelector("[wire\\:id]")),
    webflowAttr: Boolean(document.documentElement.getAttribute("data-wf-site")),
    shopifyMeta: Boolean(document.querySelector('meta[name="shopify-checkout-api-token"]')),
    wooBodyClass: document.body?.classList.contains("woocommerce") || false,
    elementorDom: Boolean(document.querySelector(".elementor")),
    wpRestApi: Boolean(document.querySelector('link[rel="https://api.w.org/"]')),
    yoastComment: headHtml.includes("yoast seo"),
    rankMathComment: headHtml.includes("rank math"),
    styledComponents: Boolean(document.querySelector("style[data-styled]")),
    emotionStyle: Boolean(document.querySelector("style[data-emotion]")),
    muiStyle: Boolean(document.querySelector('style[data-emotion*="mui"], .MuiBox-root')),
    chakraStyle: Boolean(document.querySelector(".chakra-ui-light, .chakra-ui-dark")),
    antdClass: Boolean(document.querySelector('[class*="ant-"]')),
    tailwindCssVar: hasTailwindCssVar,
    bootstrapCssVar: hasBootstrapCssVar,
    laravelCsrf: Boolean(document.querySelector('meta[name="csrf-token"]')),
    viteClient: Boolean(document.querySelector('script[src*="/@vite/"]')),
    rssLink: Boolean(document.querySelector('link[type="application/rss+xml"]')),
    ogMeta: Boolean(og_title || og_image || document.querySelector('meta[property="og:type"]')),
    whatsappLink: Boolean(document.querySelector('a[href*="wa.me"], a[href*="api.whatsapp.com"]')),
    slickDom: Boolean(document.querySelector(".slick-slider")),
    owlDom: Boolean(document.querySelector(".owl-carousel")),
    aosDom: Boolean(document.querySelector("[data-aos]")),
    youtubeEmbed: Boolean(document.querySelector('iframe[src*="youtube.com"], iframe[src*="youtu.be"]')),
    vimeoEmbed: Boolean(document.querySelector('iframe[src*="vimeo.com"]')),
    gmapsEmbed: Boolean(document.querySelector('iframe[src*="google.com/maps"], .gm-style')),
    leafletDom: Boolean(document.querySelector(".leaflet-container")),
    cf7Dom: Boolean(document.querySelector(".wpcf7, form.wpcf7-form")),
    wpformsDom: Boolean(document.querySelector(".wpforms-container")),
  };

  const signals: TechDetectionSignals = {
    pageUrl,
    stylesheets,
    scripts,
    resourceUrls,
    metaGenerator: getMeta("generator"),
    metaTags: {},
    domSignals,
    wpThemePaths,
    wpPluginPaths,
    inlineScriptHints,
    globals,
    headers,
  };

  const technologies = detectTechnologies(signals);
  const design = extractDesignTokens();
  const mediaImages = extractMediaImages(pageUrl);
  const a11y = extractAccessibilityAudit(htmlLang);
  const securityHeaders = evaluateSecurityHeaders(headers, isHttps);

  return {
    pageUrl,
    title,
    desc,
    canonical,
    robots,
    h1s,
    h2count,
    h3count,
    headingsDetail,
    og_title,
    og_desc,
    og_image,
    og_url,
    tw_card,
    tw_title,
    tw_desc,
    schemaTypes,
    schemaData,
    images: {
      total: imgTotal,
      sinAlt: missingAltImgs.length,
      emptyAlt: emptyAltImgs.length,
      sinAltList: imgsSinAlt,
      webp: imgWebp,
      lazy: imgLazy,
      missingDimensions,
    },
    wordCount,
    links,
    linksTotal: seen.size,
    linksInternalTotal,
    linksExternalTotal,
    security: {
      isHttps,
      hasCookiePolicy,
      hasPrivacy,
      hasViewport,
      hasFavicon,
      htmlLang,
      hasHreflang,
    },
    securityHeaders,
    performance: {
      ttfb,
      domContentLoaded,
      loadTime,
      resourceCount,
      fcp,
      lcp,
      cls,
      transferBytes,
    },
    a11y,
    technologies,
    design,
    mediaImages,
  };
}

function extractAccessibilityAudit(htmlLang: string): AccessibilityAudit {
  const headingEls = [...document.querySelectorAll("h1, h2, h3, h4, h5, h6")].filter(
    (el) => !el.closest("#wpadminbar")
  );
  const headingSkips: string[] = [];
  let prevLevel = 0;
  for (const el of headingEls) {
    const lvl = parseInt(el.tagName.slice(1), 10);
    if (prevLevel > 0 && lvl > prevLevel + 1) {
      const skip = `H${prevLevel} → H${lvl}`;
      if (!headingSkips.includes(skip)) headingSkips.push(skip);
    }
    prevLevel = lvl;
  }

  let buttonsWithoutLabel = 0;
  for (const btn of document.querySelectorAll("button, [role='button']")) {
    if (btn.closest("#wpadminbar")) continue;
    const text = (btn.textContent || "").trim();
    const aria = (btn.getAttribute("aria-label") || btn.getAttribute("aria-labelledby") || btn.getAttribute("title") || "").trim();
    if (!text && !aria) buttonsWithoutLabel++;
  }

  let inputsWithoutLabel = 0;
  for (const inp of document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
    "input:not([type='hidden']):not([type='submit']):not([type='button']):not([type='reset']), textarea, select"
  )) {
    if (inp.closest("#wpadminbar")) continue;
    const id = inp.id;
    const hasForLabel = Boolean(id && document.querySelector(`label[for="${CSS.escape(id)}"]`));
    const hasWrappingLabel = Boolean(inp.closest("label"));
    const hasAria = Boolean(inp.getAttribute("aria-label") || inp.getAttribute("aria-labelledby") || inp.getAttribute("title"));
    if (!hasForLabel && !hasWrappingLabel && !hasAria) inputsWithoutLabel++;
  }

  let linksWithoutText = 0;
  for (const a of document.querySelectorAll("a[href]")) {
    if (a.closest("#wpadminbar")) continue;
    const text = (a.textContent || "").trim();
    const aria = (a.getAttribute("aria-label") || a.getAttribute("title") || "").trim();
    const imgAlt = a.querySelector("img[alt]")?.getAttribute("alt")?.trim() || "";
    if (!text && !aria && !imgAlt) linksWithoutText++;
  }

  const missingLang = !htmlLang;
  let score = 100;
  if (missingLang) score -= 15;
  if (headingSkips.length > 0) score -= Math.min(20, headingSkips.length * 10);
  if (buttonsWithoutLabel > 0) score -= Math.min(25, buttonsWithoutLabel * 5);
  if (inputsWithoutLabel > 0) score -= Math.min(25, inputsWithoutLabel * 8);
  if (linksWithoutText > 0) score -= Math.min(15, linksWithoutText * 3);

  return {
    headingSkips,
    buttonsWithoutLabel,
    inputsWithoutLabel,
    linksWithoutText,
    missingLang,
    score: Math.max(0, score),
  };
}

function evaluateSecurityHeaders(
  headers: Record<string, string>,
  isHttps: boolean
): SecurityHeadersData {
  const secKeys = [
    "strict-transport-security",
    "content-security-policy",
    "x-frame-options",
    "x-content-type-options",
    "referrer-policy",
    "permissions-policy",
    "cross-origin-opener-policy",
  ];
  const secHeaders: Record<string, string> = {};
  for (const k of secKeys) {
    if (headers[k]) secHeaders[k] = headers[k];
  }

  let mixedContentCount = 0;
  if (isHttps) {
    const els = document.querySelectorAll("img[src^='http://'], script[src^='http://'], iframe[src^='http://'], link[href^='http://'][rel='stylesheet']");
    mixedContentCount = els.length;
  }

  let score = 0;
  if (isHttps) score += 20;
  if (secHeaders["strict-transport-security"]) score += 20;
  if (secHeaders["content-security-policy"]) score += 20;
  if (secHeaders["x-frame-options"] || secHeaders["content-security-policy"]?.includes("frame-ancestors")) score += 12;
  if (secHeaders["x-content-type-options"]) score += 10;
  if (secHeaders["referrer-policy"]) score += 10;
  if (secHeaders["permissions-policy"]) score += 8;
  if (mixedContentCount > 0) score = Math.max(0, score - 15);

  const grade: SecurityHeadersData["grade"] =
    score >= 92 ? "A+" : score >= 80 ? "A" : score >= 65 ? "B" : score >= 50 ? "C" : score >= 35 ? "D" : "F";

  return { headers: secHeaders, mixedContentCount, grade, score };
}

function rgbToHex(rgbStr: string): string | null {
  const m = rgbStr.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (!m) return null;
  const alpha = m[4] !== undefined ? parseFloat(m[4]) : 1;
  if (alpha < 0.15) return null;
  const toHex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, "0");
  return `#${toHex(Number(m[1]))}${toHex(Number(m[2]))}${toHex(Number(m[3]))}`.toUpperCase();
}

function isSaturatedColor(hex: string): boolean {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max - min > 38;
}

function extractDesignTokens(): { colors: ColorSwatch[]; fonts: FontInfo[] } {
  const colorMap = new Map<string, { rgb: string; bg: number; text: number; accent: number }>();

  const bump = (raw: string, bucket: "bg" | "text" | "accent") => {
    const hex = rgbToHex(raw);
    if (!hex) return;
    const entry = colorMap.get(hex) || { rgb: raw, bg: 0, text: 0, accent: 0 };
    entry[bucket]++;
    colorMap.set(hex, entry);
  };

  const els = document.querySelectorAll<HTMLElement>(
    "body, header, nav, main, section, footer, h1, h2, h3, p, a, button, [class*='btn' i], input"
  );
  const sampleLimit = Math.min(els.length, 320);
  for (let i = 0; i < sampleLimit; i++) {
    const el = els[i];
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") continue;
    const tag = el.tagName.toLowerCase();
    const isInteractive = tag === "a" || tag === "button" || el.className?.toString().toLowerCase().includes("btn");
    bump(cs.backgroundColor, isInteractive ? "accent" : "bg");
    bump(cs.color, isInteractive ? "accent" : "text");
    if (cs.borderTopWidth !== "0px") bump(cs.borderTopColor, "accent");
  }

  const colors: ColorSwatch[] = [...colorMap.entries()]
    .map(([hex, v]) => {
      const count = v.bg + v.text + v.accent;
      let role: "bg" | "text" | "accent" = "bg";
      if (isSaturatedColor(hex) && (v.accent > 0 || v.bg > 0)) role = "accent";
      else if (v.text > v.bg) role = "text";
      return { hex, rgb: v.rgb, count, role };
    })
    .sort((a, b) => {
      // Prioritize saturated brand/accent colors, then frequency
      const satDiff = Number(isSaturatedColor(b.hex)) - Number(isSaturatedColor(a.hex));
      if (satDiff !== 0 && (a.count >= 2 || b.count >= 2)) return satDiff;
      return b.count - a.count;
    })
    .slice(0, 18);

  const fonts: FontInfo[] = [];
  const seenFont = new Set<string>();
  const recordFont = (selector: string, usage: "heading" | "body") => {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) return;
    const cs = getComputedStyle(el);
    const primary = cs.fontFamily.split(",")[0]?.replace(/['"]/g, "").trim() || cs.fontFamily;
    const key = `${usage}:${primary.toLowerCase()}`;
    if (!primary || seenFont.has(key)) return;
    seenFont.add(key);
    fonts.push({ family: primary, size: cs.fontSize, weight: cs.fontWeight, usage });
  };
  recordFont("h1", "heading");
  recordFont("h2", "heading");
  recordFont("body", "body");
  recordFont("p", "body");

  return { colors, fonts };
}

function guessImageExt(url: string): string {
  const clean = url.split("?")[0].split("#")[0].toLowerCase();
  const m = clean.match(/\.([a-z0-9]{2,5})$/);
  if (m) return m[1].toUpperCase();
  if (url.startsWith("data:image/")) {
    const dm = url.match(/^data:image\/([a-z0-9+.-]+);/i);
    if (dm) return dm[1].replace("svg+xml", "svg").toUpperCase();
  }
  return "IMG";
}

function isPlaceholderDataUrl(url: string): boolean {
  if (!url.startsWith("data:")) return false;
  if (url.startsWith("data:image/svg+xml")) return true;
  if (url.startsWith("data:image/gif") && url.length < 200) return true;
  if (url.length < 180) return true;
  return false;
}

function pickBestSrcset(srcset: string | null): string {
  if (!srcset) return "";
  let bestUrl = "";
  let bestScore = -1;
  for (const part of srcset.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const pieces = trimmed.split(/\s+/);
    const candidate = pieces[0];
    if (!candidate || isPlaceholderDataUrl(candidate)) continue;
    const desc = pieces[1] || "";
    let score = 1;
    if (desc.endsWith("w")) score = parseInt(desc, 10) || 1;
    else if (desc.endsWith("x")) score = Math.round((parseFloat(desc) || 1) * 1000);
    if (score >= bestScore) {
      bestScore = score;
      bestUrl = candidate;
    }
  }
  return bestUrl;
}

function extractUrlsFromCssValue(cssVal: string): string[] {
  const out: string[] = [];
  const re = /url\(\s*["']?([^"')]+)["']?\s*\)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(cssVal)) !== null) {
    if (m[1]) out.push(m[1].trim());
  }
  return out;
}

function extractMediaImages(pageUrl: string): MediaImageItem[] {
  const seen = new Map<string, MediaImageItem>();
  const MAX_IMAGES = 150;

  const isTrackingOrAdminUrl = (u: string): boolean => {
    const low = u.toLowerCase();
    return (
      low.includes("facebook.com/tr") ||
      low.includes("google-analytics.com/collect") ||
      low.includes("google-analytics.com/g/collect") ||
      low.includes("doubleclick.net/") ||
      low.includes("bat.bing.com/") ||
      low.includes("px.ads.linkedin.com/") ||
      low.includes("analytics.tiktok.com/") ||
      low.includes("mc.yandex.ru/")
    );
  };

  const pushImg = (rawSrc: string, alt: string, width: number, height: number) => {
    if (!rawSrc) return;
    const trimmed = rawSrc.trim();
    if (!trimmed || trimmed === "none" || isPlaceholderDataUrl(trimmed)) return;
    let abs = trimmed;
    if (!trimmed.startsWith("data:")) {
      try {
        abs = new URL(trimmed, pageUrl).href;
      } catch {
        return;
      }
      if (!abs.startsWith("http://") && !abs.startsWith("https://")) return;
      if (isTrackingOrAdminUrl(abs)) return;
    }
    if ((width > 0 && width <= 4) || (height > 0 && height <= 4)) return;

    const existing = seen.get(abs);
    if (existing) {
      if (width * height > existing.width * existing.height) {
        existing.width = width;
        existing.height = height;
      }
      if (!existing.alt && alt) existing.alt = alt;
      return;
    }
    if (seen.size >= MAX_IMAGES) return;
    seen.set(abs, {
      src: abs,
      alt: alt || "",
      width,
      height,
      ext: guessImageExt(abs),
    });
  };

  // 1. <img> elements (prioritize real URLs over lazy-load placeholders)
  for (const img of document.querySelectorAll("img")) {
    if (img.closest("#wpadminbar")) continue;
    const alt = img.getAttribute("alt") || "";
    const w = img.naturalWidth || img.width || 0;
    const h = img.naturalHeight || img.height || 0;

    const lazyAttrs = [
      img.getAttribute("data-src"),
      img.getAttribute("data-lazy-src"),
      img.getAttribute("data-original"),
      img.getAttribute("data-full-src"),
      img.getAttribute("data-large_image"),
      img.getAttribute("data-url"),
      img.getAttribute("data-image"),
    ];
    const srcsetUrl =
      pickBestSrcset(img.getAttribute("data-srcset")) ||
      pickBestSrcset(img.getAttribute("data-lazy-srcset")) ||
      pickBestSrcset(img.getAttribute("srcset"));

    const candidates = [
      ...lazyAttrs,
      srcsetUrl,
      img.currentSrc,
      img.getAttribute("src"),
    ];

    const best = candidates.find((c) => Boolean(c && !isPlaceholderDataUrl(c.trim())));
    if (best) pushImg(best, alt, w, h);
  }

  // 2. <picture> <source> elements
  for (const source of document.querySelectorAll("picture source")) {
    if (source.closest("#wpadminbar")) continue;
    const u =
      pickBestSrcset(source.getAttribute("data-srcset")) ||
      pickBestSrcset(source.getAttribute("srcset"));
    if (u) pushImg(u, "", 0, 0);
  }

  // 3. CSS background-image, lazy data-bg attributes, and Elementor background settings
  const bgEls = document.querySelectorAll<HTMLElement>(
    "header, section, main, article, aside, footer, div, figure, a, span, li"
  );
  const bgLimit = Math.min(bgEls.length, 1800);
  for (let i = 0; i < bgLimit && seen.size < MAX_IMAGES; i++) {
    const el = bgEls[i];
    if (el.closest("#wpadminbar")) continue;

    // Lazy background attributes (WP Rocket, LiteSpeed, Elementor, etc.)
    const dataBg =
      el.getAttribute("data-bg") ||
      el.getAttribute("data-background") ||
      el.getAttribute("data-background-image") ||
      el.getAttribute("data-lazy-background") ||
      el.getAttribute("data-bg-hidpi");
    if (dataBg) {
      pushImg(dataBg, "", Math.round(el.clientWidth), Math.round(el.clientHeight));
    }

    // Elementor data-settings JSON (background_image & background_slideshow_gallery)
    const dataSettings = el.getAttribute("data-settings");
    if (dataSettings && dataSettings.includes("http")) {
      try {
        const parsed = JSON.parse(dataSettings) as Record<string, unknown>;
        const bgObj = parsed.background_image as { url?: string } | undefined;
        if (bgObj?.url) pushImg(bgObj.url, "", Math.round(el.clientWidth), Math.round(el.clientHeight));
        const gallery = parsed.background_slideshow_gallery as Array<{ url?: string }> | undefined;
        if (Array.isArray(gallery)) {
          for (const item of gallery) {
            if (item?.url) pushImg(item.url, "", Math.round(el.clientWidth), Math.round(el.clientHeight));
          }
        }
      } catch {
        // ignore invalid JSON
      }
    }

    // Computed CSS background-image
    const bg = getComputedStyle(el).backgroundImage;
    if (bg && bg !== "none" && bg.includes("url(")) {
      const urls = extractUrlsFromCssValue(bg);
      for (const u of urls) {
        pushImg(u, "", Math.round(el.clientWidth), Math.round(el.clientHeight));
      }
    }
  }

  // 4. Video posters & Open Graph / Twitter preview images
  for (const video of document.querySelectorAll("video[poster]")) {
    const poster = video.getAttribute("poster");
    if (poster) pushImg(poster, "", video.clientWidth || 0, video.clientHeight || 0);
  }
  const ogImg = document.querySelector('meta[property="og:image" i]')?.getAttribute("content");
  if (ogImg) pushImg(ogImg, "og:image", 0, 0);

  // 5. Loaded image resources from PerformanceResourceTiming (catches CSS stylesheets, ::before/::after, Shadow DOM, popups)
  try {
    const imgExtRe = /\.(jpe?g|png|webp|avif|gif|svg)(\?|$|#)/i;
    const entries = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
    for (const entry of entries) {
      if (seen.size >= MAX_IMAGES) break;
      const url = entry.name;
      if (!url || !url.startsWith("http")) continue;
      if (url.includes("gravatar.com/avatar")) continue;
      const isImgInitiator = entry.initiatorType === "img" || entry.initiatorType === "image";
      if (isImgInitiator || imgExtRe.test(url)) {
        pushImg(url, "", 0, 0);
      }
    }
  } catch {
    // ignore
  }

  // Sort larger real photos first so tiny icons don't bury hero/product images
  return [...seen.values()].sort((a, b) => b.width * b.height - a.width * a.height);
}
