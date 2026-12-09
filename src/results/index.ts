import { icons } from "../shared/icons";
import { lookupHostingAndDomain } from "../shared/hosting";
import { I18N, getSavedLang, getSavedTheme, saveLang, saveTheme } from "../shared/i18n";
import { downloadSiteAuditPdf } from "../shared/pdf-generator";
import { H1_MAX_LEN, H1_MIN_LEN, calculateSeoScore, collectSchemaTypes, isIndexable } from "../shared/scoring";
import {
  evaluateSecurityHeadersFromMap,
  inspectTechFilesAndGeo,
  type TechFilesAndGeoResult,
} from "../shared/security-geo";
import { detectTechnologies, flattenTechnologies } from "../shared/tech-detector";
import type {
  DuplicateGroup,
  HostingInfo,
  Lang,
  SecurityHeadersData,
  SiteAggregate,
  SiteIssue,
  SitePageResult,
  TechCategories,
  Theme,
} from "../shared/types";

let currentLang: Lang = getSavedLang();
let currentTheme: Theme = getSavedTheme();

const state = {
  startUrl: "",
  origin: "",
  hostname: "",
  cancelled: false,
  results: [] as SitePageResult[],
  homepageTech: null as TechCategories | null,
  hosting: null as HostingInfo | null,
  securityHeaders: null as SecurityHeadersData | null,
  geo: null as TechFilesAndGeoResult | null,
  totalUrls: 0,
  recentFeed: [] as SitePageResult[],
  currentFilter: "all" as "all" | "issues" | "errors",
  currentSort: { col: "score", dir: "asc" as "asc" | "desc" },
  searchTerm: "",
  activeIssueKey: null as string | null,
  aggregate: null as SiteAggregate | null,
};

const CONFIG = {
  fetchTimeout: 15000,
  maxSitemapDepth: 4,
  recentFeedSize: 8,
  delayBetweenRequests: 110,
};

const ASSET_RE = /\.(jpg|jpeg|png|gif|webp|avif|svg|css|js|pdf|zip|mp4|mp3|mov|avi|woff2?|ttf|eot|ico|xml|json|txt|webmanifest)(\?|$)/i;
const SKIP_PATH_RE = /\/(wp-admin|wp-json|wp-login|wp-content\/uploads|wp-includes|feed|trackback|xmlrpc\.php|cart|checkout|my-account|cdn-cgi)(\/|$|\?)/i;

const $ = <T extends HTMLElement = HTMLElement>(id: string): T | null =>
  document.getElementById(id) as T | null;

const t = () => I18N[currentLang];

function esc(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function applyTheme(theme: Theme): void {
  currentTheme = theme;
  document.documentElement.setAttribute("data-theme", theme);
  const ico = $("dark-icon");
  const lbl = $("dark-label");
  if (ico) ico.innerHTML = theme === "dark" ? icons.sun(13) : icons.moon(13);
  if (lbl) lbl.textContent = theme === "dark" ? t().btn_dark_off : t().btn_dark_on;
}

function applyLang(): void {
  const tr = t();
  document.documentElement.lang = currentLang;
  const set = (id: string, val: string) => {
    const el = $(id);
    if (el) el.textContent = val;
  };
  set("logo-sub", tr.logo_sub);
  set("sa-badge", tr.sa_badge);
  set("btn-lang", currentLang === "es" ? "EN" : "ES");
  set("dark-label", currentTheme === "dark" ? tr.btn_dark_off : tr.btn_dark_on);
  set("err-title", tr.sa_err_title);
  set("sa-title", tr.sa_title);
  set("sa-intro", tr.sa_intro);
  set("sa-cfg-title", tr.sa_cfg_title);
  set("lbl-max-pages", tr.sa_max_pages);
  set("hint-max-pages", tr.sa_max_pages_hint);
  set("lbl-concurrency", tr.sa_concurrency);
  set("hint-concurrency", tr.sa_concurrency_hint);
  set("lbl-ignore-sitemap", tr.sa_ignore_sitemap);
  set("desc-ignore-sitemap", tr.sa_ignore_sitemap_desc);
  set("btn-start-txt", tr.sa_start);
  set("btn-cancel", tr.sa_cancel);
  set("res-title", tr.sa_results_title);
  set("btn-new-audit", tr.sa_new_audit);
  set("txt-md", currentLang === "en" ? "Copy Markdown" : "Copiar Markdown");
  set("txt-json", "JSON");
  set("txt-csv", tr.sa_export_csv);
  set("txt-pdf", tr.sa_export_pdf);
  set("hdr-issues", tr.sa_issues_hdr);
  set("hdr-tech", tr.sa_tech_hdr);
  set("hdr-dups", tr.sa_dups_hdr);
  set("flt-all", tr.sa_filter_all);
  set("flt-issues", tr.sa_filter_issues);
  set("flt-errors", tr.sa_filter_errors);
  set("tbl-sort-hint", tr.sa_tbl_sort_hint);
  const search = $<HTMLInputElement>("tbl-search");
  if (search) search.placeholder = tr.sa_search_ph;

  if (state.aggregate) renderAllResults();
}

function showStep(id: "error" | "config" | "progress" | "results"): void {
  document.querySelectorAll(".step").forEach((s) => s.classList.remove("on"));
  $(`step-${id}`)?.classList.add("on");
}

function showError(msg: string): void {
  const el = $("err-msg");
  if (el) el.textContent = msg;
  showStep("error");
}

async function timedFetch(url: string): Promise<Response | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), CONFIG.fetchTimeout);
  try {
    return await fetch(url, { signal: ctrl.signal, credentials: "omit", redirect: "follow" });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function normalizeUrl(url: string): string {
  try {
    const u = new URL(url);
    u.hash = "";
    let path = u.pathname || "/";
    if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
    return u.origin + path + (u.search || "");
  } catch {
    return url;
  }
}

function isValidCrawlUrl(url: string, origin: string): boolean {
  try {
    const u = new URL(url);
    if (u.origin !== origin) return false;
    if (ASSET_RE.test(u.pathname)) return false;
    if (SKIP_PATH_RE.test(u.pathname)) return false;
    return true;
  } catch {
    return false;
  }
}

function stripOrigin(url: string): string {
  try {
    const u = new URL(url);
    return (u.pathname || "/") + (u.search || "");
  } catch {
    return url;
  }
}

async function getRawHeadersViaBg(url: string): Promise<Record<string, string>> {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage({ action: "getRawHeaders", url }, (res) => {
        if (chrome.runtime.lastError || !res?.success || !res.headers) resolve({});
        else resolve(res.headers as Record<string, string>);
      });
    } catch {
      resolve({});
    }
  });
}

// ── Homepage Tech, Security & Schema Signals ────────────────────
async function analyzeHomepageMeta(url: string): Promise<{
  tech: TechCategories | null;
  securityHeaders: SecurityHeadersData;
  schemaTypes: string[];
  wordCount: number;
}> {
  const [res, rawBgHeaders] = await Promise.all([timedFetch(url), getRawHeadersViaBg(url)]);
  const headers: Record<string, string> = {};
  if (res) {
    res.headers.forEach((v, k) => {
      headers[k.toLowerCase()] = v;
    });
  }
  const mergedHeaders = { ...headers, ...rawBgHeaders };
  const securityHeaders = evaluateSecurityHeadersFromMap(mergedHeaders, url.startsWith("https://"));

  if (!res || !res.ok) {
    return { tech: null, securityHeaders, schemaTypes: [], wordCount: 0 };
  }
  const html = await res.text();
  let doc: Document;
  try {
    doc = new DOMParser().parseFromString(html, "text/html");
  } catch {
    return { tech: null, securityHeaders, schemaTypes: [], wordCount: 0 };
  }
  const schemaSet = new Set<string>();
  doc.querySelectorAll('script[type="application/ld+json"]').forEach((s) => {
    try {
      collectSchemaTypes(JSON.parse(s.textContent || ""), schemaSet);
    } catch {
      // ignore
    }
  });
  const wordCount = (doc.body?.textContent || "")
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 2).length;

  const stylesheets = [...doc.querySelectorAll('link[rel="stylesheet"]')]
    .map((l) => l.getAttribute("href") || "")
    .filter(Boolean);
  const scripts = [...doc.querySelectorAll("script[src]")]
    .map((s) => s.getAttribute("src") || "")
    .filter(Boolean);
  const allUrls = [...stylesheets, ...scripts];
  const wpThemePaths = [
    ...new Set(
      allUrls
        .map((u) => (/\/wp-content\/themes\/([^/?#'"]+)/i.exec(u) || [])[1])
        .filter((x): x is string => Boolean(x))
    ),
  ];
  const wpPluginPaths = [
    ...new Set(
      allUrls
        .map((u) => (/\/wp-content\/plugins\/([^/?#'"]+)/i.exec(u) || [])[1])
        .filter((x): x is string => Boolean(x))
    ),
  ];
  const inlineScriptHints = [...doc.querySelectorAll("script:not([src])")]
    .slice(0, 12)
    .map((s) => (s.textContent || "").substring(0, 800))
    .join("\n");
  const headHtml = (doc.head?.innerHTML || "").toLowerCase();

  const tech = detectTechnologies({
    pageUrl: url,
    stylesheets,
    scripts,
    resourceUrls: [],
    metaGenerator: doc.querySelector('meta[name="generator" i]')?.getAttribute("content") || "",
    metaTags: {},
    domSignals: {
      ngVersion: doc.querySelector("[ng-version]")?.getAttribute("ng-version") || false,
      nextData: Boolean(doc.getElementById("__NEXT_DATA__")),
      nuxtRoot: Boolean(doc.getElementById("__nuxt")),
      gatsbyRoot: Boolean(doc.getElementById("___gatsby")),
      reactRoot: Boolean(doc.querySelector("[data-reactroot]")),
      vueAttr: headHtml.includes("data-v-"),
      astroAttr: Boolean(doc.querySelector("astro-island") || headHtml.includes("data-astro-cid")),
      svelteClass: headHtml.includes("svelte-"),
      alpineAttr: Boolean(doc.querySelector("[x-data]")),
      htmxAttr: Boolean(doc.querySelector("[hx-get], [hx-post]")),
      livewireAttr: Boolean(doc.querySelector("[wire\\:id]")),
      webflowAttr: Boolean(doc.documentElement.getAttribute("data-wf-site")),
      shopifyMeta: Boolean(doc.querySelector('meta[name="shopify-checkout-api-token"]')),
      wooBodyClass: doc.body?.classList.contains("woocommerce") || false,
      elementorDom: Boolean(doc.querySelector(".elementor")),
      wpRestApi: Boolean(doc.querySelector('link[rel="https://api.w.org/"]')),
      yoastComment: headHtml.includes("yoast seo"),
      rankMathComment: headHtml.includes("rank math"),
      styledComponents: Boolean(doc.querySelector("style[data-styled]")),
      emotionStyle: Boolean(doc.querySelector("style[data-emotion]")),
      laravelCsrf: Boolean(doc.querySelector('meta[name="csrf-token"]')),
      rssLink: Boolean(doc.querySelector('link[type="application/rss+xml"]')),
      ogMeta: Boolean(doc.querySelector('meta[property="og:title"], meta[property="og:type"]')),
      whatsappLink: Boolean(doc.querySelector('a[href*="wa.me"]')),
    },
    wpThemePaths,
    wpPluginPaths,
    inlineScriptHints,
    globals: {},
    headers: mergedHeaders,
  });

  return { tech, securityHeaders, schemaTypes: [...schemaSet], wordCount };
}

// ── Sitemap & Link Crawl ────────────────────────────────────────
function decodeXmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

async function parseSitemap(xml: string, depth: number): Promise<string[]> {
  if (depth > CONFIG.maxSitemapDepth) return [];
  const sitemapTags = xml.match(/<sitemap[\s>][\s\S]*?<\/sitemap>/gi) || [];
  if (sitemapTags.length > 0) {
    const all: string[] = [];
    for (const tag of sitemapTags) {
      if (state.cancelled) break;
      const m = tag.match(/<loc>([\s\S]*?)<\/loc>/i);
      if (!m) continue;
      const subUrl = decodeXmlEntities(m[1].trim());
      setProgress({ current: subUrl });
      const res = await timedFetch(subUrl);
      if (!res || !res.ok) continue;
      const subUrls = await parseSitemap(await res.text(), depth + 1);
      all.push(...subUrls);
      if (all.length > 5000) break;
    }
    return all;
  }
  const urlTags = xml.match(/<url[\s>][\s\S]*?<\/url>/gi) || [];
  return urlTags
    .map((tag) => {
      const m = tag.match(/<loc>([\s\S]*?)<\/loc>/i);
      return m ? decodeXmlEntities(m[1].trim()) : null;
    })
    .filter((u): u is string => Boolean(u));
}

async function trySitemap(origin: string): Promise<string[] | null> {
  const candidates = [
    `${origin}/sitemap.xml`,
    `${origin}/sitemap_index.xml`,
    `${origin}/sitemap-index.xml`,
    `${origin}/wp-sitemap.xml`,
    `${origin}/sitemap1.xml`,
  ];
  const robots = await timedFetch(`${origin}/robots.txt`);
  if (robots && robots.ok) {
    const text = await robots.text();
    for (const m of text.matchAll(/^\s*Sitemap:\s*(\S+)/gim)) {
      candidates.unshift(m[1].trim());
    }
  }
  const tried = new Set<string>();
  for (const c of candidates) {
    if (tried.has(c) || state.cancelled) continue;
    tried.add(c);
    const res = await timedFetch(c);
    if (!res || !res.ok) continue;
    const text = await res.text();
    if (!text.toLowerCase().includes("<loc")) continue;
    const urls = await parseSitemap(text, 0);
    if (urls.length) return urls;
  }
  return null;
}

function extractLinks(html: string, baseUrl: string, origin: string): string[] {
  const links = new Set<string>();
  const re = /<a\s[^>]*href=["']([^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const href = m[1];
    if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("javascript:")) {
      continue;
    }
    try {
      const abs = new URL(href, baseUrl).href.split("#")[0];
      if (isValidCrawlUrl(abs, origin)) links.add(abs);
    } catch {
      // ignore
    }
  }
  return [...links];
}

async function linkCrawl(startUrl: string, maxFound: number): Promise<string[]> {
  const visited = new Set([normalizeUrl(startUrl)]);
  const queue = [startUrl];
  const found = [startUrl];
  const maxDiscovery = Math.min(80, Math.max(20, Math.floor(maxFound / 2)));
  let fetches = 0;

  while (queue.length > 0 && found.length < maxFound && fetches < maxDiscovery && !state.cancelled) {
    const batch = queue.splice(0, 4);
    await Promise.all(
      batch.map(async (url) => {
        if (state.cancelled) return;
        fetches++;
        const res = await timedFetch(url);
        if (!res || !res.ok) return;
        const links = extractLinks(await res.text(), url, state.origin);
        for (const l of links) {
          const norm = normalizeUrl(l);
          if (!visited.has(norm) && found.length < maxFound) {
            visited.add(norm);
            found.push(l);
            queue.push(l);
          }
        }
      })
    );
  }
  return found;
}

// ── Page Audit ──────────────────────────────────────────────────
function emptyPage(url: string, status: number, error: string): SitePageResult {
  return {
    url,
    status,
    success: false,
    error,
    title: "",
    desc: "",
    canonical: "",
    robots: "",
    h1s: [],
    h1Count: 0,
    firstH1: "",
    h2count: 0,
    h3count: 0,
    og_title: "",
    og_desc: "",
    og_image: "",
    og_url: "",
    tw_card: "",
    tw_title: "",
    tw_desc: "",
    schemaTypes: [],
    schemaCount: 0,
    imgTotal: 0,
    imgSinAlt: 0,
    wordCount: 0,
    indexable: true,
    isHttps: url.startsWith("https://"),
    titleLen: 0,
    descLen: 0,
    score: 0,
  };
}

async function analyzePage(url: string): Promise<SitePageResult> {
  const res = await timedFetch(url);
  if (!res) return emptyPage(url, 0, "Timeout");
  if (!res.ok) return emptyPage(url, res.status, `HTTP ${res.status}`);
  const ct = (res.headers.get("content-type") || "").toLowerCase();
  if (ct && !ct.includes("html")) return emptyPage(url, res.status, ct.split(";")[0]);

  const html = await res.text();
  let doc: Document;
  try {
    doc = new DOMParser().parseFromString(html, "text/html");
  } catch {
    return emptyPage(url, res.status, "Parse error");
  }

  const getMeta = (name: string) =>
    (
      doc.querySelector(`meta[name="${name}" i]`) ||
      doc.querySelector(`meta[property="${name}" i]`)
    )?.getAttribute("content")?.trim() || "";

  const title = doc.querySelector("title")?.textContent?.trim() || "";
  const desc = getMeta("description");
  const canonical = doc.querySelector('link[rel="canonical" i]')?.getAttribute("href")?.trim() || "";
  const robots = getMeta("robots");
  const h1s = [...doc.querySelectorAll("h1")].map((e) => (e.textContent || "").trim()).filter(Boolean);
  const h2count = doc.querySelectorAll("h2").length;
  const h3count = doc.querySelectorAll("h3").length;
  const og_title = getMeta("og:title");
  const og_desc = getMeta("og:description");
  const og_image = getMeta("og:image");
  const og_url = getMeta("og:url");
  const tw_card = getMeta("twitter:card");
  const tw_title = getMeta("twitter:title");
  const tw_desc = getMeta("twitter:description");

  const schemaSet = new Set<string>();
  doc.querySelectorAll('script[type="application/ld+json"]').forEach((s) => {
    try {
      collectSchemaTypes(JSON.parse(s.textContent || ""), schemaSet);
    } catch {
      // ignore
    }
  });
  const schemaTypes = [...schemaSet];

  const imgs = [...doc.querySelectorAll("img")];
  const imgSinAlt = imgs.filter((i) => i.getAttribute("alt") === null).length;
  const wordCount = (doc.body?.textContent || "")
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 2).length;

  const indexable = isIndexable(robots);
  const isHttps = url.startsWith("https://");
  const score = calculateSeoScore({
    title,
    desc,
    canonical,
    robots,
    h1Count: h1s.length,
    firstH1: h1s[0] || "",
    og_title,
    og_desc,
    og_image,
    og_url,
    tw_card,
    tw_title,
    tw_desc,
    schemaCount: schemaTypes.length,
    isHttps,
  });

  return {
    url,
    status: res.status,
    success: true,
    title,
    desc,
    canonical,
    robots,
    h1s,
    h1Count: h1s.length,
    firstH1: h1s[0] || "",
    h2count,
    h3count,
    og_title,
    og_desc,
    og_image,
    og_url,
    tw_card,
    tw_title,
    tw_desc,
    schemaTypes,
    schemaCount: schemaTypes.length,
    imgTotal: imgs.length,
    imgSinAlt,
    wordCount,
    indexable,
    isHttps,
    titleLen: title.length,
    descLen: desc.length,
    score,
  };
}

// ── Progress & Orchestration ────────────────────────────────────
function setProgress(opts: { stage?: string; title?: string; current?: string }): void {
  if (opts.stage !== undefined) {
    const el = $("prog-stage");
    if (el) el.textContent = opts.stage;
  }
  if (opts.title !== undefined) {
    const el = $("prog-title");
    if (el) el.textContent = opts.title;
  }
  if (opts.current !== undefined) {
    const el = $("prog-current");
    if (el) el.textContent = opts.current || "—";
  }
}

function updateProgress(done: number, total: number, currentUrl: string): void {
  const pct = total ? Math.round((done / total) * 100) : 0;
  const bar = $("prog-bar");
  const l = $("prog-meta-l");
  const r = $("prog-meta-r");
  const cur = $("prog-current");
  if (bar) bar.style.width = `${pct}%`;
  if (l) l.textContent = t().sa_processed.replace("{n}", String(done));
  if (r) r.textContent = `${t().sa_of_total.replace("{n}", String(total))} (${pct}%)`;
  if (cur) cur.textContent = currentUrl || "—";
}

function addFeedItem(r: SitePageResult): void {
  state.recentFeed.unshift(r);
  if (state.recentFeed.length > CONFIG.recentFeedSize) state.recentFeed.pop();
  const feed = $("prog-feed");
  if (!feed) return;
  feed.innerHTML = state.recentFeed
    .map((item) => {
      const ok = item.success && item.status >= 200 && item.status < 400;
      return `<div class="prog-feed-item">
        <span class="badge ${ok ? "b-ok" : "b-err"}">${item.status || "ERR"}</span>
        <span class="prog-feed-url">${esc(stripOrigin(item.url))}</span>
      </div>`;
    })
    .join("");
}

async function startAudit(): Promise<void> {
  const maxPages = parseInt($<HTMLInputElement>("max-pages")?.value || "100", 10);
  const concurrency = parseInt($<HTMLInputElement>("concurrency")?.value || "3", 10);
  const forceCrawl = Boolean($<HTMLInputElement>("force-crawl")?.checked);

  state.cancelled = false;
  state.results = [];
  state.recentFeed = [];
  state.activeIssueKey = null;
  state.currentFilter = "all";
  state.searchTerm = "";

  showStep("progress");
  setProgress({ stage: t().sa_stage_prep, title: t().sa_prog_home, current: state.startUrl });
  updateProgress(0, 0, state.startUrl);
  const feed = $("prog-feed");
  if (feed) feed.innerHTML = "";

  const [hpMeta, hostingInfo] = await Promise.all([
    analyzeHomepageMeta(state.startUrl),
    lookupHostingAndDomain(state.hostname),
  ]);
  state.homepageTech = hpMeta.tech;
  state.securityHeaders = hpMeta.securityHeaders;
  state.hosting = hostingInfo;
  state.geo = await inspectTechFilesAndGeo(state.origin, hpMeta.schemaTypes, hpMeta.wordCount);
  if (state.cancelled) return;

  let urls: string[] = [];
  if (!forceCrawl) {
    setProgress({ stage: t().sa_stage_disc, title: t().sa_prog_sitemap, current: `${state.origin}/sitemap.xml` });
    urls = (await trySitemap(state.origin)) || [];
  }
  if (state.cancelled) return;

  if (!urls.length) {
    setProgress({ stage: t().sa_stage_disc, title: t().sa_prog_links, current: state.startUrl });
    urls = await linkCrawl(state.startUrl, maxPages * 2);
  }
  if (state.cancelled) return;

  if (!urls.includes(state.startUrl)) urls.unshift(state.startUrl);

  const seen = new Set<string>();
  urls = urls
    .map((u) => {
      try {
        return new URL(u, state.startUrl).href;
      } catch {
        return null;
      }
    })
    .filter((u): u is string => Boolean(u))
    .map(normalizeUrl)
    .filter((u) => isValidCrawlUrl(u, state.origin))
    .filter((u) => {
      if (seen.has(u)) return false;
      seen.add(u);
      return true;
    })
    .slice(0, maxPages);

  if (!urls.length) {
    showError(t().sa_err_no_pages);
    return;
  }

  state.totalUrls = urls.length;
  setProgress({
    stage: t().sa_stage_crawl,
    title: t().sa_prog_crawling.replace("{n}", String(urls.length)).replace("{host}", state.hostname),
    current: "",
  });

  let idx = 0;
  const workers = Array.from({ length: concurrency }, async () => {
    while (idx < urls.length && !state.cancelled) {
      const url = urls[idx++];
      const res = await analyzePage(url);
      state.results.push(res);
      addFeedItem(res);
      updateProgress(state.results.length, urls.length, url);
      if (CONFIG.delayBetweenRequests) await sleep(CONFIG.delayBetweenRequests);
    }
  });
  await Promise.all(workers);

  if (state.cancelled && state.results.length === 0) {
    showStep("config");
    return;
  }

  state.aggregate = aggregate(state.results);
  showStep("results");
  renderAllResults();
}

function aggregate(results: SitePageResult[]): SiteAggregate {
  const success = results.filter((r) => r.success);
  const failed = results.filter((r) => !r.success);

  const defs: Array<{
    key: string;
    sev: "err" | "warn";
    filter: (r: SitePageResult) => boolean;
    countFn?: (rs: SitePageResult[]) => number;
  }> = [
    { key: "title-missing", sev: "err", filter: (r) => r.success && !r.title },
    { key: "title-too-short", sev: "warn", filter: (r) => r.success && Boolean(r.title) && r.titleLen < 30 },
    { key: "title-too-long", sev: "warn", filter: (r) => r.success && r.titleLen > 65 },
    { key: "desc-missing", sev: "err", filter: (r) => r.success && !r.desc },
    { key: "desc-too-short", sev: "warn", filter: (r) => r.success && Boolean(r.desc) && r.descLen < 80 },
    { key: "desc-too-long", sev: "warn", filter: (r) => r.success && r.descLen > 165 },
    { key: "h1-missing", sev: "err", filter: (r) => r.success && r.h1Count === 0 },
    { key: "h1-multiple", sev: "warn", filter: (r) => r.success && r.h1Count > 1 },
    { key: "h1-too-short", sev: "warn", filter: (r) => r.success && r.h1Count === 1 && r.firstH1.length < H1_MIN_LEN },
    { key: "h1-too-long", sev: "warn", filter: (r) => r.success && r.h1Count === 1 && r.firstH1.length > H1_MAX_LEN },
    { key: "canonical-missing", sev: "warn", filter: (r) => r.success && !r.canonical },
    { key: "schema-missing", sev: "warn", filter: (r) => r.success && r.schemaCount === 0 },
    { key: "og-image-missing", sev: "warn", filter: (r) => r.success && !r.og_image },
    { key: "noindex", sev: "err", filter: (r) => r.success && !r.indexable },
    {
      key: "imgs-no-alt",
      sev: "warn",
      filter: (r) => r.success && r.imgSinAlt > 0,
      countFn: (rs) => rs.reduce((s, r) => s + r.imgSinAlt, 0),
    },
    { key: "http-error", sev: "err", filter: (r) => !r.success },
  ];

  const issues: SiteIssue[] = defs
    .map((d) => {
      const matches = results.filter(d.filter);
      return {
        key: d.key,
        labelKey: d.key,
        sev: d.sev,
        count: d.countFn ? d.countFn(matches) : matches.length,
        pageCount: matches.length,
        urls: matches.map((r) => r.url),
      };
    })
    .filter((i) => i.count > 0);

  const pushMap = (m: Map<string, string[]>, k: string, v: string) => {
    const arr = m.get(k) || [];
    arr.push(v);
    m.set(k, arr);
  };
  const tMap = new Map<string, string[]>();
  const dMap = new Map<string, string[]>();
  const hMap = new Map<string, string[]>();
  for (const r of success) {
    if (r.title) pushMap(tMap, r.title, r.url);
    if (r.desc) pushMap(dMap, r.desc, r.url);
    if (r.firstH1) pushMap(hMap, r.firstH1, r.url);
  }
  const duplicates: DuplicateGroup[] = [];
  tMap.forEach((urls, text) => urls.length > 1 && duplicates.push({ type: "Title", text, urls }));
  dMap.forEach((urls, text) => urls.length > 1 && duplicates.push({ type: "Description", text, urls }));
  hMap.forEach((urls, text) => urls.length > 1 && duplicates.push({ type: "H1", text, urls }));
  duplicates.sort((a, b) => b.urls.length - a.urls.length);

  const avgScore = success.length
    ? Math.round(success.reduce((s, r) => s + r.score, 0) / success.length)
    : 0;

  return { total: results.length, success: success.length, failed: failed.length, avgScore, issues, duplicates };
}

function renderAllResults(): void {
  const agg = state.aggregate;
  if (!agg) return;
  const tr = t();

  const sub = $("res-sub");
  if (sub) {
    sub.textContent =
      tr.sa_results_sub
        .replace("{total}", String(agg.total))
        .replace("{host}", state.hostname)
        .replace("{score}", String(agg.avgScore)) +
      (state.cancelled ? tr.sa_cancelled_suffix : "");
  }

  const totalIssues = agg.issues.reduce((s, i) => s + i.count, 0);
  const sumGrid = $("sum-grid");
  if (sumGrid) {
    const scoreCol = agg.avgScore >= 80 ? "var(--ok-solid)" : agg.avgScore >= 50 ? "var(--warn-solid)" : "var(--err-solid)";
    sumGrid.innerHTML =
      `<div class="sum-card"><div class="sum-num num">${agg.total}</div><div class="sum-lbl">${esc(tr.sa_sum_pages)}</div><div class="sum-desc">${esc(tr.sa_sum_ok_err.replace("{ok}", String(agg.success)).replace("{err}", String(agg.failed)))}</div></div>` +
      `<div class="sum-card"><div class="sum-num num" style="color:${scoreCol}">${agg.avgScore}</div><div class="sum-lbl">${esc(tr.sa_sum_score)}</div><div class="sum-desc">${esc(agg.avgScore >= 80 ? tr.s_excellent : agg.avgScore >= 60 ? tr.s_good : tr.s_urgent)}</div></div>` +
      `<div class="sum-card"><div class="sum-num num">${totalIssues}</div><div class="sum-lbl">${esc(tr.sa_sum_issues)}</div><div class="sum-desc">${esc(tr.sa_sum_issue_types.replace("{n}", String(agg.issues.length)))}</div></div>` +
      `<div class="sum-card"><div class="sum-num num">${agg.duplicates.length}</div><div class="sum-lbl">${esc(tr.sa_sum_dups)}</div><div class="sum-desc">${esc(agg.duplicates.length ? tr.sa_sum_dups_desc : tr.sa_sum_no_dups)}</div></div>`;
  }

  // Hosting & Domain card
  const hostCard = $("hosting-card");
  const hostGrid = $("hosting-grid");
  const hdrHost = $("hdr-hosting");
  if (hostCard && hostGrid) {
    const h = state.hosting;
    if (h) {
      if (hdrHost) hdrHost.textContent = tr.sa_hosting_hdr;
      hostCard.style.display = "block";
      hostGrid.innerHTML =
        `<div class="sum-card"><div class="sum-lbl">${esc(tr.host_provider)}</div><div style="font-size:15px;font-weight:700;margin-top:4px">${esc(h.hostingProvider || "—")}</div><div class="sum-desc">${esc([h.ip, h.asn].filter(Boolean).join(" · ") || "—")}</div></div>` +
        `<div class="sum-card"><div class="sum-lbl">${esc(tr.host_location)}</div><div style="font-size:15px;font-weight:700;margin-top:4px">${esc(h.location || "—")}</div><div class="sum-desc">${esc(h.rootDomain)}</div></div>` +
        `<div class="sum-card"><div class="sum-lbl">${esc(tr.host_registrar)}</div><div style="font-size:15px;font-weight:700;margin-top:4px">${esc(h.registrar || "—")}</div><div class="sum-desc">${esc(h.expiresDate ? `${tr.host_expires}: ${h.expiresDate}` : "—")}</div></div>` +
        `<div class="sum-card"><div class="sum-lbl">Nameservers</div><div style="font-size:12.5px;font-weight:700;font-family:var(--font-mono);margin-top:5px">${esc(h.nameservers[0] || "—")}</div><div class="sum-desc" style="font-family:var(--font-mono)">${esc(h.nameservers[1] || "—")}</div></div>`;
    } else {
      hostCard.style.display = "none";
    }
  }

  // Security HTTP & GEO / AI Readiness card
  const secGeoCard = $("sec-geo-card");
  const secGeoGrid = $("sec-geo-grid");
  const hdrSecGeo = $("hdr-sec-geo");
  if (secGeoCard && secGeoGrid && (state.securityHeaders || state.geo)) {
    const isEn = currentLang === "en";
    if (hdrSecGeo) {
      hdrSecGeo.textContent = isEn
        ? "HTTP Security & AI Readiness (GEO)"
        : "Seguridad HTTP & Preparación IA (GEO)";
    }
    secGeoCard.style.display = "block";
    const sh = state.securityHeaders;
    const g = state.geo;
    const gradeCol = !sh
      ? "var(--ink)"
      : sh.grade.startsWith("A")
        ? "var(--ok-solid)"
        : sh.grade === "B" || sh.grade === "C"
          ? "var(--warn-solid)"
          : "var(--err-solid)";
    const geoCol = !g
      ? "var(--ink)"
      : g.geoScore >= 75
        ? "var(--ok-solid)"
        : g.geoScore >= 50
          ? "var(--warn-solid)"
          : "var(--err-solid)";
    const hdrCount = sh ? Object.keys(sh.headers).length : 0;
    const allowedBots = g ? g.aiBots.filter((b) => b.allowed).length : 0;
    const totalBots = g ? g.aiBots.length : 0;
    const filesSummary = g
      ? [
          `robots.txt: ${g.robotsTxt.exists ? "OK" : "—"}`,
          `sitemap: ${g.sitemapXml.exists ? "OK" : "—"}`,
          `llms.txt: ${g.llmsTxt.exists ? "OK" : "—"}`,
        ].join(" · ")
      : "—";

    secGeoGrid.innerHTML =
      `<div class="sum-card"><div class="sum-lbl">${isEn ? "HTTP Security" : "Seguridad HTTP"}</div><div class="sum-num num" style="color:${gradeCol};margin-top:2px">${esc(sh?.grade || "—")}</div><div class="sum-desc">${sh ? `${sh.score}/100 · ${hdrCount}/6 ${isEn ? "headers" : "cabeceras"}` : "—"}</div></div>` +
      `<div class="sum-card"><div class="sum-lbl">${isEn ? "GEO / AI Score" : "Preparación IA (GEO)"}</div><div class="sum-num num" style="color:${geoCol};margin-top:2px">${g ? g.geoScore : "—"}</div><div class="sum-desc">${isEn ? "Out of 100" : "Sobre 100"}</div></div>` +
      `<div class="sum-card"><div class="sum-lbl">${isEn ? "AI Crawlers" : "Bots de IA"}</div><div class="sum-num num" style="margin-top:2px">${allowedBots}/${totalBots}</div><div class="sum-desc">${isEn ? "Allowed in robots.txt" : "Permitidos en robots.txt"}</div></div>` +
      `<div class="sum-card"><div class="sum-lbl">${isEn ? "Technical Files" : "Archivos Técnicos"}</div><div style="font-size:12px;font-weight:700;font-family:var(--font-mono);margin-top:6px;line-height:1.5">${esc(filesSummary)}</div></div>`;
  } else if (secGeoCard) {
    secGeoCard.style.display = "none";
  }

  // Issues
  const issCount = $("iss-count");
  const issList = $("iss-list");
  if (issCount) issCount.textContent = String(agg.issues.length);
  if (issList) {
    issList.innerHTML = agg.issues.length
      ? agg.issues
          .map(
            (i) =>
              `<div class="issue" data-issue="${esc(i.key)}"><div class="issue-dot ${i.sev}"></div><div class="issue-text">${esc(tr.sa_issues_labels[i.key] || i.key)}</div><span class="badge b-neutral num">${i.pageCount || i.count}</span></div>`
          )
          .join("")
      : `<div style="padding:14px 0;color:var(--ok);font-size:13px">${esc(tr.no_issues)}</div>`;
    issList.querySelectorAll<HTMLElement>(".issue").forEach((el) => {
      el.addEventListener("click", () => {
        state.activeIssueKey = el.dataset.issue || null;
        state.currentFilter = "issues";
        document.querySelectorAll(".tbl-filter").forEach((b) =>
          b.classList.toggle("on", b.getAttribute("data-filter") === "issues")
        );
        renderTable();
        document.querySelector(".tbl-card")?.scrollIntoView({ behavior: "smooth" });
      });
    });
  }

  // Tech
  const flatTech = state.homepageTech ? flattenTechnologies(state.homepageTech) : [];
  const techCount = $("tech-count");
  const techGrid = $("tech-grid");
  if (techCount) techCount.textContent = String(flatTech.length);
  if (techGrid) {
    techGrid.innerHTML = flatTech.length
      ? flatTech
          .map(
            (item) =>
              `<span class="tech-pill">${esc(item.name)}${item.version ? `<small>v${esc(item.version)}</small>` : ""}</span>`
          )
          .join("")
      : `<span style="color:var(--ink-3);font-size:12.5px">${esc(tr.no_tech)}</span>`;
  }

  // Duplicates
  const dupsSec = $("dups-section");
  const dupCount = $("dup-count");
  const dupList = $("dup-list");
  if (dupsSec && dupCount && dupList) {
    if (!agg.duplicates.length) {
      dupsSec.style.display = "none";
    } else {
      dupsSec.style.display = "block";
      dupCount.textContent = String(agg.duplicates.length);
      dupList.innerHTML = agg.duplicates
        .slice(0, 25)
        .map(
          (d) => `<div class="dup-group">
            <div class="dup-text">${esc(d.text.slice(0, 180))} <span class="badge b-warn">${esc(d.type)} × ${d.urls.length}</span></div>
            ${d.urls.slice(0, 5).map((u) => `<div class="dup-url">${esc(stripOrigin(u))}</div>`).join("")}
          </div>`
        )
        .join("");
    }
  }

  renderTable();
}

function hasAnyIssue(r: SitePageResult): boolean {
  if (!r.success) return true;
  if (!r.title || r.titleLen < 30 || r.titleLen > 65) return true;
  if (!r.desc || r.descLen < 80 || r.descLen > 165) return true;
  if (r.h1Count !== 1) return true;
  if (!r.canonical || r.schemaCount === 0 || !r.indexable || r.imgSinAlt > 0) return true;
  return false;
}

function sortValue(r: SitePageResult, col: string): string | number {
  switch (col) {
    case "url": return r.url;
    case "status": return r.status;
    case "score": return r.score;
    case "title": return r.title.toLowerCase();
    case "descLen": return r.descLen;
    case "h1Count": return r.h1Count;
    case "canonical": return r.canonical ? 1 : 0;
    case "schemaCount": return r.schemaCount;
    case "indexable": return r.indexable ? 1 : 0;
    case "imgSinAlt": return r.imgSinAlt;
    default: return 0;
  }
}

function renderTable(): void {
  let rows = [...state.results];
  if (state.currentFilter === "errors") {
    rows = rows.filter((r) => !r.success);
  } else if (state.currentFilter === "issues") {
    if (state.activeIssueKey && state.aggregate) {
      const iss = state.aggregate.issues.find((i) => i.key === state.activeIssueKey);
      if (iss) {
        const set = new Set(iss.urls);
        rows = rows.filter((r) => set.has(r.url));
      } else {
        rows = rows.filter(hasAnyIssue);
      }
    } else {
      rows = rows.filter(hasAnyIssue);
    }
  }

  if (state.searchTerm) {
    const q = state.searchTerm;
    rows = rows.filter(
      (r) =>
        r.url.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.desc.toLowerCase().includes(q)
    );
  }

  const { col, dir } = state.currentSort;
  rows.sort((a, b) => {
    const va = sortValue(a, col);
    const vb = sortValue(b, col);
    if (va < vb) return dir === "asc" ? -1 : 1;
    if (va > vb) return dir === "asc" ? 1 : -1;
    return 0;
  });

  const body = $("tbl-body");
  if (body) {
    body.innerHTML = rows.length
      ? rows
          .map((r) => {
            const stCls = r.success && r.status < 300 ? "b-ok" : "b-err";
            const scCls = r.score >= 70 ? "b-ok" : r.score >= 40 ? "b-warn" : "b-err";
            return `<tr>
              <td><a class="cell-url-link" href="${esc(r.url)}" target="_blank" rel="noopener">${esc(stripOrigin(r.url))}</a></td>
              <td><span class="badge ${stCls} num">${r.status || "ERR"}</span></td>
              <td>${r.success ? `<span class="badge ${scCls} num">${r.score}</span>` : "—"}</td>
              <td class="cell-title" title="${esc(r.title)}">${esc(r.title || "—")} <small class="num" style="color:var(--ink-3)">${r.success ? r.titleLen : ""}</small></td>
              <td class="cell-num num">${r.success ? r.descLen : "—"}</td>
              <td class="cell-num num">${r.success ? r.h1Count : "—"}</td>
              <td>${r.success ? (r.canonical ? '<span style="color:var(--ok-solid);font-weight:700">✓</span>' : '<span style="color:var(--ink-3)">—</span>') : "—"}</td>
              <td class="cell-num num">${r.success ? r.schemaCount : "—"}</td>
              <td>${r.success ? (r.indexable ? '<span style="color:var(--ok-solid);font-weight:700">✓</span>' : '<span style="color:var(--err-solid);font-weight:700">NO</span>') : "—"}</td>
              <td class="cell-num num">${r.success ? r.imgSinAlt : "—"}</td>
            </tr>`;
          })
          .join("")
      : `<tr><td colspan="10" style="text-align:center;padding:32px;color:var(--ink-3)">${esc(t().sa_tbl_empty)}</td></tr>`;
  }

  const cnt = $("tbl-count");
  if (cnt) cnt.textContent = `${rows.length} / ${state.results.length}`;
}

function exportCSV(): void {
  if (!state.results.length) return;
  const cols: Array<[string, (r: SitePageResult) => string | number]> = [
    ["URL", (r) => r.url],
    ["Status", (r) => r.status || "ERR"],
    ["Score", (r) => (r.success ? r.score : "")],
    ["Title", (r) => r.title],
    ["Title Length", (r) => r.titleLen],
    ["Description", (r) => r.desc],
    ["Description Length", (r) => r.descLen],
    ["H1 Count", (r) => r.h1Count],
    ["First H1", (r) => r.firstH1],
    ["Canonical", (r) => r.canonical],
    ["Robots", (r) => r.robots],
    ["Indexable", (r) => (r.indexable ? "Yes" : "No")],
    ["Schema Types", (r) => r.schemaTypes.join("; ")],
    ["OG Image", (r) => r.og_image],
    ["Word Count", (r) => r.wordCount],
    ["Images Total", (r) => r.imgTotal],
    ["Images Missing Alt", (r) => r.imgSinAlt],
  ];
  const csvEsc = (v: string | number) => {
    const s = String(v ?? "");
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv =
    "\uFEFF" +
    cols.map((c) => c[0]).join(",") +
    "\n" +
    state.results.map((r) => cols.map((c) => csvEsc(c[1](r))).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `webanalyzer-audit-${state.hostname}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function buildSiteAuditMarkdown(): string {
  const agg = state.aggregate;
  if (!agg) return "";
  const isEn = currentLang === "en";
  const tr = t();
  const techs = state.homepageTech ? flattenTechnologies(state.homepageTech).map((x) => x.name + (x.version ? ` v${x.version}` : "")) : [];
  const lines: string[] = [
    `# WebAnalyzer Pro — Site Audit: ${state.hostname}`,
    `- **URL**: ${state.startUrl}`,
    `- **${isEn ? "Pages audited" : "Páginas auditadas"}**: ${agg.total} (${agg.success} OK, ${agg.failed} ${isEn ? "errors" : "errores"})`,
    `- **${isEn ? "Average SEO Score" : "Score SEO promedio"}**: ${agg.avgScore}/100`,
  ];
  if (state.securityHeaders) {
    lines.push(
      `- **${isEn ? "HTTP Security" : "Seguridad HTTP"}**: ${state.securityHeaders.grade} (${state.securityHeaders.score}/100) — ${Object.keys(state.securityHeaders.headers).join(", ") || "none"}`
    );
  }
  if (state.geo) {
    const bots = state.geo.aiBots.map((b) => `${b.bot}: ${b.allowed ? "OK" : "BLOCKED"}`).join(", ");
    lines.push(
      `- **GEO / AI Readiness**: ${state.geo.geoScore}/100 | robots.txt: ${state.geo.robotsTxt.exists ? "OK" : "NO"} | sitemap.xml: ${state.geo.sitemapXml.exists ? "OK" : "NO"} | llms.txt: ${state.geo.llmsTxt.exists ? "OK" : "NO"}`
    );
    lines.push(`- **AI Bots**: ${bots}`);
  }
  if (state.hosting) {
    lines.push(
      `- **Hosting**: ${state.hosting.hostingProvider || "—"} (${[state.hosting.ip, state.hosting.asn, state.hosting.location].filter(Boolean).join(" · ") || "—"})`
    );
    lines.push(
      `- **Registrar**: ${state.hosting.registrar || "—"}${state.hosting.expiresDate ? ` (Exp: ${state.hosting.expiresDate})` : ""}`
    );
  }
  if (techs.length) {
    lines.push(`- **Tech Stack**: ${techs.join(", ")}`);
  }

  lines.push("", `## ${tr.sa_issues_hdr}`);
  if (agg.issues.length === 0) {
    lines.push(isEn ? "- No issues detected." : "- Sin problemas detectados.");
  } else {
    for (const iss of agg.issues) {
      lines.push(`- **[${iss.sev.toUpperCase()}]** ${tr.sa_issues_labels[iss.key] || iss.key}: ${iss.pageCount || iss.count}`);
    }
  }

  if (agg.duplicates.length > 0) {
    lines.push("", `## ${tr.sa_dups_hdr}`);
    for (const dup of agg.duplicates.slice(0, 20)) {
      lines.push(`- **${dup.type}** (${dup.urls.length}x): "${dup.text}" → ${dup.urls.slice(0, 5).join(", ")}`);
    }
  }

  lines.push("", `## ${isEn ? "Pages Summary (lowest scores first)" : "Resumen de páginas (menor score primero)"}`);
  lines.push("| URL | HTTP | Score | Title (len) | Desc (len) | H1 | Schema | No Alt |");
  lines.push("| --- | --- | --- | --- | --- | --- | --- | --- |");
  const sorted = [...state.results].sort((a, b) => a.score - b.score).slice(0, 50);
  for (const r of sorted) {
    lines.push(
      `| ${stripOrigin(r.url)} | ${r.status || "ERR"} | ${r.score} | ${r.titleLen} | ${r.descLen} | ${r.h1Count} | ${r.schemaCount} | ${r.imgSinAlt} |`
    );
  }
  return lines.join("\n");
}

function copyMarkdown(): void {
  const md = buildSiteAuditMarkdown();
  if (!md) return;
  navigator.clipboard.writeText(md).then(() => {
    const txt = $("txt-md");
    if (txt) {
      const orig = txt.textContent;
      txt.textContent = t().copied;
      setTimeout(() => {
        txt.textContent = orig;
      }, 1800);
    }
  });
}

function exportJSON(): void {
  if (!state.aggregate) return;
  const payload = {
    generatedAt: new Date().toISOString(),
    tool: "WebAnalyzer Pro v4.0",
    hostname: state.hostname,
    startUrl: state.startUrl,
    summary: state.aggregate,
    hosting: state.hosting,
    securityHeaders: state.securityHeaders,
    geo: state.geo,
    technologies: state.homepageTech,
    pages: state.results,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `webanalyzer-audit-${state.hostname}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

document.addEventListener("DOMContentLoaded", () => {
  const icoMd = $("ico-md");
  const icoJson = $("ico-json");
  const icoCsv = $("ico-csv");
  const icoPdf = $("ico-pdf");
  if (icoMd) icoMd.innerHTML = icons.copy(14);
  if (icoJson) icoJson.innerHTML = icons.code(14);
  if (icoCsv) icoCsv.innerHTML = icons.fileText(14);
  if (icoPdf) icoPdf.innerHTML = icons.download(14);

  applyTheme(currentTheme);
  applyLang();

  const params = new URLSearchParams(location.search);
  state.startUrl = params.get("url") || "";
  if (!state.startUrl) {
    showError(t().sa_err_no_url);
    return;
  }
  try {
    const u = new URL(state.startUrl);
    if (!["http:", "https:"].includes(u.protocol)) {
      showError(t().sa_err_proto);
      return;
    }
    state.origin = u.origin;
    state.hostname = u.hostname;
    const hd = $("hdr-domain");
    if (hd) hd.textContent = u.hostname;
    document.title = `Site Audit — ${u.hostname}`;
  } catch {
    showError(t().sa_err_invalid);
    return;
  }

  $("btn-dark")?.addEventListener("click", () => {
    const next: Theme = currentTheme === "dark" ? "light" : "dark";
    saveTheme(next);
    applyTheme(next);
  });

  $("btn-lang")?.addEventListener("click", () => {
    currentLang = currentLang === "es" ? "en" : "es";
    saveLang(currentLang);
    applyLang();
  });

  $("btn-start")?.addEventListener("click", () => void startAudit());
  $("btn-new-audit")?.addEventListener("click", () => showStep("config"));
  $("btn-cancel")?.addEventListener("click", () => {
    state.cancelled = true;
    if (state.results.length > 0) {
      state.aggregate = aggregate(state.results);
      showStep("results");
      renderAllResults();
    } else {
      showStep("config");
    }
  });

  $("btn-md")?.addEventListener("click", copyMarkdown);
  $("btn-json")?.addEventListener("click", exportJSON);
  $("btn-csv")?.addEventListener("click", exportCSV);
  $("btn-pdf")?.addEventListener("click", () => {
    if (!state.aggregate) return;
    downloadSiteAuditPdf(
      state.hostname,
      state.aggregate,
      state.results,
      state.homepageTech,
      state.hosting,
      currentLang,
      state.securityHeaders,
      state.geo
    );
  });

  $<HTMLInputElement>("max-pages")?.addEventListener("input", (e) => {
    const el = $("max-pages-val");
    if (el) el.textContent = (e.target as HTMLInputElement).value;
  });
  $<HTMLInputElement>("concurrency")?.addEventListener("input", (e) => {
    const el = $("concur-val");
    if (el) el.textContent = (e.target as HTMLInputElement).value;
  });
  $<HTMLInputElement>("tbl-search")?.addEventListener("input", (e) => {
    state.searchTerm = (e.target as HTMLInputElement).value.trim().toLowerCase();
    state.activeIssueKey = null;
    renderTable();
  });

  document.querySelectorAll<HTMLButtonElement>(".tbl-filter").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tbl-filter").forEach((b) => b.classList.remove("on"));
      btn.classList.add("on");
      state.currentFilter = (btn.dataset.filter as "all" | "issues" | "errors") || "all";
      state.activeIssueKey = null;
      renderTable();
    });
  });

  document.querySelectorAll<HTMLTableCellElement>("th[data-sort]").forEach((th) => {
    th.addEventListener("click", () => {
      const col = th.dataset.sort!;
      if (state.currentSort.col === col) {
        state.currentSort.dir = state.currentSort.dir === "asc" ? "desc" : "asc";
      } else {
        state.currentSort = { col, dir: "asc" };
      }
      renderTable();
    });
  });
});
