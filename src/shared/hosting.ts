import type { HostingInfo } from "./types";

const MULTI_PART_TLDS = new Set([
  "com.pe", "org.pe", "gob.pe", "edu.pe", "net.pe",
  "com.mx", "org.mx", "gob.mx", "edu.mx",
  "com.ar", "com.co", "com.br", "com.ec", "com.uy", "com.py", "com.bo", "com.ve",
  "co.uk", "org.uk", "ac.uk", "com.au", "com.es", "co.jp", "co.in",
]);

export function getRootDomain(hostname: string): string {
  const clean = hostname.toLowerCase().replace(/^www\./, "");
  const parts = clean.split(".");
  if (parts.length <= 2) return clean;
  const lastTwo = parts.slice(-2).join(".");
  if (MULTI_PART_TLDS.has(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join(".");
  }
  return lastTwo;
}

async function fetchJson<T>(
  url: string,
  timeoutMs = 5000,
  headers?: Record<string, string>
): Promise<T | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      credentials: "omit",
      redirect: "follow",
      headers,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function inferProviderFromNS(nameservers: string[]): string | undefined {
  const joined = nameservers.join(" ").toLowerCase();
  if (!joined) return undefined;
  const map: Array<[string, string]> = [
    ["cloudflare", "Cloudflare"],
    ["dns-parking", "Hostinger"],
    ["hostinger", "Hostinger"],
    ["domaincontrol", "GoDaddy"],
    ["godaddy", "GoDaddy"],
    ["siteground", "SiteGround"],
    ["sgvps", "SiteGround"],
    ["bluehost", "Bluehost"],
    ["hostgator", "HostGator"],
    ["banahosting", "BanaHosting"],
    ["a2hosting", "A2 Hosting"],
    ["inmotionhosting", "InMotion Hosting"],
    ["ui-dns", "IONOS (1&1)"],
    ["1and1", "IONOS (1&1)"],
    ["ionos", "IONOS"],
    ["porkbun", "Porkbun"],
    ["awsdns", "Amazon AWS (Route 53)"],
    ["googledomains", "Google Cloud / Squarespace"],
    ["google.com", "Google Cloud DNS"],
    ["squarespacedns", "Squarespace"],
    ["digitalocean", "DigitalOcean"],
    ["vercel-dns", "Vercel"],
    ["netlify", "Netlify"],
    ["registrar-servers", "Namecheap"],
    ["namecheaphosting", "Namecheap"],
    ["wixdns", "Wix"],
    ["shopify", "Shopify"],
    ["wpengine", "WP Engine"],
    ["kinsta", "Kinsta"],
    ["cloudways", "Cloudways"],
    ["dreamhost", "DreamHost"],
    ["linode", "Akamai / Linode"],
    ["ovh", "OVHcloud"],
    ["hetzner", "Hetzner"],
    ["contabo", "Contabo"],
    ["vultr", "Vultr"],
    ["azure-dns", "Microsoft Azure"],
    ["webhostbox", "HostGator / Endurance"],
    ["hostmonster", "HostMonster"],
    ["hostpapa", "HostPapa"],
    ["cpanel", "cPanel Hosting"],
    ["yachay", "Yachay (Perú)"],
    ["rcp.net.pe", "RCP (Perú)"],
    ["donweb", "DonWeb"],
    ["wnpower", "WNPower"],
    ["neolo", "Neolo"],
  ];
  const match = map.find(([k]) => joined.includes(k));
  return match?.[1];
}

function formatIsoDate(raw?: string): string | undefined {
  if (!raw) return undefined;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toISOString().slice(0, 10);
}

interface DohResponse {
  Answer?: Array<{ type: number; data: string }>;
}

interface IpWhoResponse {
  success?: boolean;
  country?: string;
  city?: string;
  connection?: {
    asn?: number;
    org?: string;
    isp?: string;
  };
}

interface IpInfoResponse {
  org?: string;
  city?: string;
  country?: string;
}

interface GeoJsResponse {
  organization_name?: string;
  asn?: number;
  city?: string;
  country?: string;
}

interface RdapEntity {
  roles?: string[];
  handle?: string;
  vcardArray?: [string, Array<[string, unknown, string, unknown]>];
  entities?: RdapEntity[];
}

interface RdapResponse {
  entities?: RdapEntity[];
  nameservers?: Array<{ ldhName?: string }>;
  events?: Array<{ eventAction?: string; eventDate?: string }>;
}

function extractNameFromVcard(ent: RdapEntity): string | undefined {
  const rows = ent.vcardArray?.[1];
  if (!Array.isArray(rows)) return undefined;
  for (const field of ["fn", "org"]) {
    const row = rows.find((r) => r[0] === field);
    if (row && typeof row[3] === "string" && row[3].trim()) {
      return row[3].trim();
    }
  }
  return undefined;
}

function extractRegistrar(rdap: RdapResponse | null): string | undefined {
  const search = (entities?: RdapEntity[]): string | undefined => {
    if (!entities) return undefined;
    for (const ent of entities) {
      if (ent.roles?.includes("registrar")) {
        const name = extractNameFromVcard(ent);
        if (name) return name;
        if (ent.handle) return ent.handle;
      }
      const nested = search(ent.entities);
      if (nested) return nested;
    }
    return undefined;
  };
  return search(rdap?.entities);
}

async function fetchDns(name: string, type: "A" | "AAAA" | "NS"): Promise<DohResponse | null> {
  const google = await fetchJson<DohResponse>(
    `https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${type}`,
    4500
  );
  if (google?.Answer?.length) return google;
  return fetchJson<DohResponse>(
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`,
    4500,
    { Accept: "application/dns-json" }
  );
}

function getDirectRdapUrl(rootDomain: string): string | null {
  const enc = encodeURIComponent(rootDomain);
  if (rootDomain.endsWith(".com")) return `https://rdap.verisign.com/com/v1/domain/${enc}`;
  if (rootDomain.endsWith(".net")) return `https://rdap.verisign.com/net/v1/domain/${enc}`;
  if (rootDomain.endsWith(".org")) return `https://rdap.publicinterestregistry.org/rdap/domain/${enc}`;
  if (rootDomain.endsWith(".io")) return `https://rdap.identitydigital.services/rdap/domain/${enc}`;
  if (rootDomain.endsWith(".dev") || rootDomain.endsWith(".app")) {
    return `https://pubapi.registry.google/rdap/domain/${enc}`;
  }
  return null;
}

async function fetchRdap(rootDomain: string): Promise<RdapResponse | null> {
  const headers = { Accept: "application/rdap+json, application/json" };
  const directUrl = getDirectRdapUrl(rootDomain);
  if (directUrl) {
    const direct = await fetchJson<RdapResponse>(directUrl, 6000, headers);
    if (direct) return direct;
  }
  return fetchJson<RdapResponse>(
    `https://rdap.org/domain/${encodeURIComponent(rootDomain)}`,
    6500,
    headers
  );
}

async function lookupIpMetadata(
  ip: string
): Promise<{ hostingProvider?: string; asn?: string; location?: string }> {
  // 1. Primary: ipwho.is
  const ipWho = await fetchJson<IpWhoResponse>(`https://ipwho.is/${encodeURIComponent(ip)}`, 4000);
  if (ipWho?.success !== false && ipWho?.connection) {
    const hostingProvider = ipWho.connection.org || ipWho.connection.isp || undefined;
    const asn = ipWho.connection.asn ? `AS${ipWho.connection.asn}` : undefined;
    const locParts = [ipWho.city, ipWho.country].filter(Boolean);
    const location = locParts.length ? locParts.join(", ") : undefined;
    if (hostingProvider || location) return { hostingProvider, asn, location };
  }

  // 2. Fallback: ipinfo.io
  const ipInfo = await fetchJson<IpInfoResponse>(`https://ipinfo.io/${encodeURIComponent(ip)}/json`, 4000);
  if (ipInfo?.org || ipInfo?.city || ipInfo?.country) {
    let asn: string | undefined;
    let hostingProvider = ipInfo.org;
    if (ipInfo.org) {
      const m = ipInfo.org.match(/^(AS\d+)\s+(.+)$/i);
      if (m) {
        asn = m[1];
        hostingProvider = m[2];
      }
    }
    const locParts = [ipInfo.city, ipInfo.country].filter(Boolean);
    return {
      hostingProvider,
      asn,
      location: locParts.length ? locParts.join(", ") : undefined,
    };
  }

  // 3. Fallback: get.geojs.io
  const geo = await fetchJson<GeoJsResponse>(`https://get.geojs.io/v1/ip/geo/${encodeURIComponent(ip)}.json`, 4000);
  if (geo?.organization_name || geo?.city || geo?.country) {
    const locParts = [geo.city, geo.country].filter(Boolean);
    return {
      hostingProvider: geo.organization_name || undefined,
      asn: geo.asn ? `AS${geo.asn}` : undefined,
      location: locParts.length ? locParts.join(", ") : undefined,
    };
  }

  return {};
}

const memoryCache = new Map<string, { data: HostingInfo; ts: number }>();
const CACHE_TTL = 10 * 60 * 1000;
const SESSION_PREFIX = "wa_host_";

async function readCachedHosting(cleanHost: string): Promise<HostingInfo | null> {
  const mem = memoryCache.get(cleanHost);
  if (mem && Date.now() - mem.ts < CACHE_TTL) return mem.data;
  try {
    const key = `${SESSION_PREFIX}${cleanHost}`;
    const stored = await chrome?.storage?.session?.get(key);
    const entry = stored?.[key] as { data?: HostingInfo; ts?: number } | undefined;
    if (entry?.data && entry.ts && Date.now() - entry.ts < CACHE_TTL) {
      memoryCache.set(cleanHost, { data: entry.data, ts: entry.ts });
      return entry.data;
    }
  } catch {
    // ignore storage errors outside extension context
  }
  return null;
}

async function writeCachedHosting(cleanHost: string, data: HostingInfo): Promise<void> {
  const entry = { data, ts: Date.now() };
  memoryCache.set(cleanHost, entry);
  try {
    await chrome?.storage?.session?.set({ [`${SESSION_PREFIX}${cleanHost}`]: entry });
  } catch {
    // ignore storage errors
  }
}

/**
 * Resolves IP, Hosting Provider (ASN/ISP), Server Location, Domain Registrar,
 * Nameservers, and Registration/Expiration dates via public DoH + RDAP + ipwho.is.
 */
export async function lookupHostingAndDomain(
  hostname: string,
  forceRefresh = false
): Promise<HostingInfo> {
  const cleanHost = hostname.toLowerCase();
  const rootDomain = getRootDomain(cleanHost);
  if (!forceRefresh) {
    const cached = await readCachedHosting(cleanHost);
    if (cached) return cached;
  }

  // 1. Parallel DNS A, DNS NS, and RDAP lookup (with DoH & registry fallbacks)
  const [aRes, nsRes, rdapRes] = await Promise.all([
    fetchDns(cleanHost, "A"),
    fetchDns(rootDomain, "NS"),
    fetchRdap(rootDomain),
  ]);

  let ip = aRes?.Answer?.find((a) => a.type === 1)?.data;
  if (!ip) {
    const aaaaRes = await fetchDns(cleanHost, "AAAA");
    ip = aaaaRes?.Answer?.find((a) => a.type === 28)?.data;
  }

  const nsFromDns = (nsRes?.Answer || [])
    .filter((a) => a.type === 2)
    .map((a) => a.data.replace(/\.$/, "").toLowerCase());
  const nsFromRdap = (rdapRes?.nameservers || [])
    .map((n) => (n.ldhName || "").replace(/\.$/, "").toLowerCase())
    .filter(Boolean);
  const nameservers = [...new Set(nsFromDns.length ? nsFromDns : nsFromRdap)].slice(0, 4);

  // 2. IP → Hosting Provider / ASN / Location (3-tier fallback)
  let hostingProvider: string | undefined;
  let asn: string | undefined;
  let location: string | undefined;
  if (ip) {
    const meta = await lookupIpMetadata(ip);
    hostingProvider = meta.hostingProvider;
    asn = meta.asn;
    location = meta.location;
  }
  if (!hostingProvider) {
    hostingProvider = inferProviderFromNS(nameservers);
  }

  const registrar = extractRegistrar(rdapRes);
  const createdRaw = rdapRes?.events?.find((e) => e.eventAction === "registration")?.eventDate;
  const expiresRaw = rdapRes?.events?.find((e) => e.eventAction === "expiration")?.eventDate;

  const info: HostingInfo = {
    domain: cleanHost,
    rootDomain,
    ip,
    hostingProvider,
    asn,
    location,
    registrar,
    nameservers,
    createdDate: formatIsoDate(createdRaw),
    expiresDate: formatIsoDate(expiresRaw),
  };

  // Only cache if we resolved at least one meaningful field
  if (ip || hostingProvider || registrar || nameservers.length > 0) {
    await writeCachedHosting(cleanHost, info);
  }
  return info;
}
