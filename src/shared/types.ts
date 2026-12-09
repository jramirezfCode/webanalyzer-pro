export type Lang = "es" | "en";
export type Theme = "light" | "dark";
export type Priority = "critical" | "high" | "medium" | "low";
export type AlertType = "ok" | "warn" | "err";

export type TechCategoryKey =
  | "cms"
  | "tema"
  | "plugins"
  | "frameworks"
  | "libs"
  | "ui"
  | "analytics"
  | "cdn"
  | "fonts"
  | "server"
  | "misc";

export interface TechItem {
  name: string;
  confidence: "Alta" | "Media";
  version?: string;
}

export type TechCategories = Record<TechCategoryKey, TechItem[]>;

export interface HeadingItem {
  text: string;
  chars: number;
  classes?: string;
}

export interface HeadingsDetail {
  h1: HeadingItem[];
  h2: HeadingItem[];
  h3: HeadingItem[];
}

export interface MissingAltImage {
  src: string;
  width: number;
  height: number;
}

export interface ImagesData {
  total: number;
  sinAlt: number;
  emptyAlt: number;
  sinAltList: MissingAltImage[];
  webp: number;
  lazy: number;
  missingDimensions: number;
  missingDimensionsList?: MissingAltImage[];
}

export interface LinkItem {
  url: string;
  fullUrl?: string;
  type: "interno" | "externo";
  rel?: string;
  text?: string;
}

export interface SecurityData {
  isHttps: boolean;
  hasCookiePolicy: boolean;
  hasPrivacy: boolean;
  hasViewport: boolean;
  hasFavicon: boolean;
  htmlLang: string;
  hasHreflang: boolean;
}

export interface TransferBreakdown {
  total: number;
  js: number;
  css: number;
  img: number;
  font: number;
  other: number;
}

export interface PerformanceMetrics {
  ttfb: number;
  domContentLoaded: number;
  loadTime: number;
  resourceCount: number;
  fcp?: number;
  lcp?: number;
  cls?: number;
  transferBytes?: TransferBreakdown;
}

export interface AccessibilityAudit {
  headingSkips: string[];
  buttonsWithoutLabel: number;
  inputsWithoutLabel: number;
  linksWithoutText: number;
  missingLang: boolean;
  score: number;
}

export interface SecurityHeadersData {
  headers: Record<string, string>;
  mixedContentCount: number;
  grade: "A+" | "A" | "B" | "C" | "D" | "F";
  score: number;
}

export interface HostingInfo {
  domain: string;
  rootDomain: string;
  ip?: string;
  hostingProvider?: string;
  asn?: string;
  location?: string;
  registrar?: string;
  nameservers: string[];
  createdDate?: string;
  expiresDate?: string;
}

export interface ColorSwatch {
  hex: string;
  rgb: string;
  count: number;
  role: "bg" | "text" | "accent";
}

export interface FontInfo {
  family: string;
  size: string;
  weight: string;
  usage: "heading" | "body";
}

export interface MediaImageItem {
  src: string;
  alt: string;
  width: number;
  height: number;
  ext: string;
}

export interface MainWorldProbeResult {
  globals: Record<string, string | boolean>;
}

export interface TechDetectionSignals {
  pageUrl: string;
  stylesheets: string[];
  scripts: string[];
  resourceUrls: string[];
  metaGenerator: string;
  domSignals: Record<string, string | boolean>;
  wpThemePaths: string[];
  wpPluginPaths: string[];
  inlineScriptHints: string;
  globals: Record<string, string | boolean>;
  headers: Record<string, string>;
}

export interface PageData {
  pageUrl: string;
  title: string;
  desc: string;
  canonical: string;
  robots: string;
  h1s: string[];
  h2count: number;
  h3count: number;
  headingsDetail: HeadingsDetail;
  og_title: string;
  og_desc: string;
  og_image: string;
  og_url: string;
  tw_card: string;
  tw_title: string;
  tw_desc: string;
  schemaTypes: string[];
  schemaData: unknown[];
  images: ImagesData;
  wordCount: number;
  links: LinkItem[];
  linksTotal: number;
  linksInternalTotal: number;
  linksExternalTotal: number;
  security: SecurityData;
  securityHeaders?: SecurityHeadersData;
  performance: PerformanceMetrics;
  a11y?: AccessibilityAudit;
  technologies: TechCategories;
  hosting?: HostingInfo;
  design?: {
    colors: ColorSwatch[];
    fonts: FontInfo[];
  };
  mediaImages?: MediaImageItem[];
  signals?: TechDetectionSignals;
}

export interface SeoField {
  v: string;
  l?: number;
  s: AlertType;
  h: string;
}

export interface AlertItem {
  m: string;
  t: AlertType;
}

export interface ScoredPageData extends PageData {
  score: number;
  alerts: AlertItem[];
  seo: Record<string, SeoField>;
  activeRecs: string[];
  platform: PlatformKey;
}

export type PlatformKey =
  | "wordpress"
  | "shopify"
  | "wix"
  | "squarespace"
  | "webflow"
  | "astro"
  | "next"
  | "nuxt"
  | "gatsby"
  | "prestashop"
  | "magento"
  | "react"
  | "vue"
  | "angular"
  | "svelte"
  | "generic";

export interface SitePageResult {
  url: string;
  status: number;
  success: boolean;
  error?: string;
  title: string;
  desc: string;
  canonical: string;
  robots: string;
  h1s: string[];
  h1Count: number;
  firstH1: string;
  h2count: number;
  h3count: number;
  og_title: string;
  og_desc: string;
  og_image: string;
  og_url: string;
  tw_card: string;
  tw_title: string;
  tw_desc: string;
  schemaTypes: string[];
  schemaCount: number;
  imgTotal: number;
  imgSinAlt: number;
  wordCount: number;
  indexable: boolean;
  isHttps: boolean;
  titleLen: number;
  descLen: number;
  score: number;
}

export interface SiteIssue {
  key: string;
  labelKey: string;
  sev: "err" | "warn";
  count: number;
  pageCount: number;
  urls: string[];
}

export interface DuplicateGroup {
  type: "Title" | "Description" | "H1";
  text: string;
  urls: string[];
}

export interface SiteAggregate {
  total: number;
  success: number;
  failed: number;
  avgScore: number;
  issues: SiteIssue[];
  duplicates: DuplicateGroup[];
}
