import type { SecurityHeadersData } from "./types";

export interface TechFileCheck {
  exists: boolean;
  status: number;
  url: string;
}

export function evaluateSecurityHeadersFromMap(
  headers: Record<string, string>,
  isHttps: boolean,
  mixedContentCount = 0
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

export interface AiBotRule {
  bot: string;
  vendor: string;
  allowed: boolean;
}

export interface TechFilesAndGeoResult {
  robotsTxt: TechFileCheck & { hasSitemapDirective: boolean };
  sitemapXml: TechFileCheck;
  llmsTxt: TechFileCheck;
  adsTxt: TechFileCheck;
  aiBots: AiBotRule[];
  geoScore: number;
}

export interface LinkCheckResult {
  url: string;
  status: number;
  ok: boolean;
  protected: boolean;
  redirected: boolean;
}

const ANTI_BOT_HOSTS = [
  "linkedin.com",
  "facebook.com",
  "instagram.com",
  "twitter.com",
  "x.com",
  "tiktok.com",
  "amazon.",
  "cloudflare.com",
];

function isAntiBotResponse(url: string, status: number): boolean {
  if (status === 999 || status === 429) return true;
  if (status === 403 || status === 401 || status === 405) {
    try {
      const host = new URL(url).hostname.toLowerCase();
      return ANTI_BOT_HOSTS.some((d) => host.includes(d));
    } catch {
      return false;
    }
  }
  return false;
}

const AI_BOTS: Array<{ bot: string; vendor: string }> = [
  { bot: "GPTBot", vendor: "OpenAI (ChatGPT)" },
  { bot: "OAI-SearchBot", vendor: "OpenAI Search" },
  { bot: "ClaudeBot", vendor: "Anthropic (Claude)" },
  { bot: "PerplexityBot", vendor: "Perplexity AI" },
  { bot: "Google-Extended", vendor: "Google Gemini / AI" },
  { bot: "CCBot", vendor: "Common Crawl" },
];

async function fetchWithTimeout(
  url: string,
  method: "GET" | "HEAD" = "GET",
  timeoutMs = 5500
): Promise<Response | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, {
      method,
      signal: ctrl.signal,
      credentials: "omit",
      redirect: "follow",
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Evaluates whether a given User-Agent is allowed to crawl "/" based on robots.txt rules.
 */
function isBotAllowedInRobots(robotsText: string, botName: string): boolean {
  if (!robotsText) return true;
  const lines = robotsText.split(/\r?\n/);
  const target = botName.toLowerCase();

  let currentAgents: string[] = [];
  const specificDisallows: string[] = [];
  const specificAllows: string[] = [];
  const wildcardDisallows: string[] = [];
  const wildcardAllows: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.split("#")[0].trim();
    if (!line) {
      currentAgents = [];
      continue;
    }
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim();

    if (key === "user-agent") {
      currentAgents.push(val.toLowerCase());
    } else if (key === "disallow" || key === "allow") {
      const matchesSpecific = currentAgents.some((a) => a === target);
      const matchesWildcard = currentAgents.some((a) => a === "*");
      if (matchesSpecific) {
        if (key === "disallow" && val) specificDisallows.push(val);
        if (key === "allow" && val) specificAllows.push(val);
      } else if (matchesWildcard) {
        if (key === "disallow" && val) wildcardDisallows.push(val);
        if (key === "allow" && val) wildcardAllows.push(val);
      }
    }
  }

  const disallows = specificDisallows.length || specificAllows.length ? specificDisallows : wildcardDisallows;
  const allows = specificDisallows.length || specificAllows.length ? specificAllows : wildcardAllows;

  if (allows.includes("/")) return true;
  if (disallows.includes("/")) return false;
  return true;
}

function isRealTextFile(res: Response | null, contentTypeHint: "text" | "xml", bodySample = ""): boolean {
  if (!res || !res.ok) return false;
  const ct = (res.headers.get("content-type") || "").toLowerCase();
  if (contentTypeHint === "xml") {
    return ct.includes("xml") || bodySample.includes("<urlset") || bodySample.includes("<sitemapindex");
  }
  // Reject soft-404 HTML pages returned with 200 OK
  if (ct.includes("text/html") && /^\s*<!doctype\s+html|<html/i.test(bodySample)) return false;
  return true;
}

export async function inspectTechFilesAndGeo(
  origin: string,
  schemaTypes: string[],
  wordCount: number
): Promise<TechFilesAndGeoResult> {
  const robotsUrl = `${origin}/robots.txt`;
  const llmsUrl = `${origin}/llms.txt`;
  const adsUrl = `${origin}/ads.txt`;
  let sitemapUrl = `${origin}/sitemap.xml`;

  const [robotsRes, llmsRes, adsRes] = await Promise.all([
    fetchWithTimeout(robotsUrl, "GET"),
    fetchWithTimeout(llmsUrl, "GET"),
    fetchWithTimeout(adsUrl, "GET"),
  ]);

  let robotsText = "";
  let robotsExists = false;
  let hasSitemapDirective = false;
  if (robotsRes?.ok) {
    robotsText = await robotsRes.text();
    robotsExists = isRealTextFile(robotsRes, "text", robotsText);
    if (robotsExists) {
      const m = robotsText.match(/^\s*Sitemap:\s*(\S+)/im);
      if (m?.[1]) {
        hasSitemapDirective = true;
        sitemapUrl = m[1].trim();
      }
    } else {
      robotsText = "";
    }
  }

  const llmsText = llmsRes?.ok ? await llmsRes.text() : "";
  const llmsExists = isRealTextFile(llmsRes, "text", llmsText) && llmsText.trim().length > 10;

  const adsText = adsRes?.ok ? await adsRes.text() : "";
  const adsExists = isRealTextFile(adsRes, "text", adsText) && adsText.trim().length > 5;

  const smRes = await fetchWithTimeout(sitemapUrl, "GET");
  const smText = smRes?.ok ? (await smRes.text()).slice(0, 600) : "";
  const smExists = isRealTextFile(smRes, "xml", smText);

  const aiBots: AiBotRule[] = AI_BOTS.map((b) => ({
    bot: b.bot,
    vendor: b.vendor,
    allowed: isBotAllowedInRobots(robotsText, b.bot),
  }));

  // Compute GEO / AI Readiness Score (0–100)
  let geoScore = 0;
  const allowedCount = aiBots.filter((b) => b.allowed).length;
  geoScore += Math.round((allowedCount / aiBots.length) * 35); // up to 35 pts for AI crawlability
  if (llmsExists) geoScore += 20; // 20 pts for /llms.txt
  if (smExists) geoScore += 10; // 10 pts for sitemap
  const lowerSchemas = schemaTypes.map((s) => s.toLowerCase());
  if (lowerSchemas.length > 0) geoScore += 15; // 15 pts for any JSON-LD
  const hasRichEntity = lowerSchemas.some((s) =>
    ["organization", "localbusiness", "article", "newsarticle", "blogposting", "faqpage", "product", "person", "howto"].includes(s)
  );
  if (hasRichEntity) geoScore += 10; // 10 pts for rich AI-friendly entity
  if (wordCount >= 300) geoScore += 10; // 10 pts for substantive content
  else if (wordCount >= 120) geoScore += 5;

  return {
    robotsTxt: {
      exists: robotsExists,
      status: robotsRes?.status || 0,
      url: robotsUrl,
      hasSitemapDirective,
    },
    sitemapXml: {
      exists: smExists,
      status: smRes?.status || 0,
      url: sitemapUrl,
    },
    llmsTxt: {
      exists: llmsExists,
      status: llmsRes?.status || 0,
      url: llmsUrl,
    },
    adsTxt: {
      exists: adsExists,
      status: adsRes?.status || 0,
      url: adsUrl,
    },
    aiBots,
    geoScore: Math.min(100, geoScore),
  };
}

/**
 * Verifies a batch of URLs concurrently using HEAD (falling back to GET on 405/403).
 */
export async function checkLinksBatch(
  urls: string[],
  onProgress?: (done: number, total: number, res: LinkCheckResult) => void
): Promise<Map<string, LinkCheckResult>> {
  const results = new Map<string, LinkCheckResult>();
  const unique = [...new Set(urls)].slice(0, 60);
  let idx = 0;
  let done = 0;

  const checkOne = async (url: string): Promise<LinkCheckResult> => {
    let res = await fetchWithTimeout(url, "HEAD", 6000);
    if (!res || res.status === 405 || res.status === 403 || res.status === 501) {
      const getRes = await fetchWithTimeout(url, "GET", 6500);
      if (getRes) res = getRes;
    }
    if (!res) {
      return { url, status: 0, ok: false, protected: false, redirected: false };
    }
    const isProtected = isAntiBotResponse(url, res.status);
    return {
      url,
      status: res.status,
      ok: (res.status >= 200 && res.status < 400) || isProtected,
      protected: isProtected,
      redirected: res.redirected,
    };
  };

  const workers = Array.from({ length: 5 }, async () => {
    while (idx < unique.length) {
      const target = unique[idx++];
      const res = await checkOne(target);
      results.set(target, res);
      done++;
      onProgress?.(done, unique.length, res);
    }
  });
  await Promise.all(workers);
  return results;
}
