import { icons } from "../shared/icons";
import {
  I18N,
  TECH_SECTIONS,
  getSavedLang,
  getSavedTheme,
  getTechDesc,
  saveLang,
  saveTheme,
} from "../shared/i18n";
import {
  captureViewportScreenshot,
  downloadConvertedImage,
  downloadSelectedImages,
  type ImageExportFormat,
  type ScreenshotFormat,
} from "../shared/media-tools";
import { downloadPageReportPdf } from "../shared/pdf-generator";
import {
  H1_MAX_LEN,
  H1_MIN_LEN,
  REC_PRIORITY,
  buildRecKeys,
  calculateSeoScore,
  detectPlatform,
  isIndexable,
  platformLabel,
} from "../shared/scoring";
import { lookupHostingAndDomain } from "../shared/hosting";
import {
  checkLinksBatch,
  inspectTechFilesAndGeo,
  type LinkCheckResult,
  type TechFilesAndGeoResult,
} from "../shared/security-geo";
import { getSolutionSteps } from "../shared/solutions";
import type { AlertItem, Lang, PageData, ScoredPageData, SeoField, Theme } from "../shared/types";

let currentLang: Lang = getSavedLang();
let currentTheme: Theme = getSavedTheme();
let currentTabId: number | null = null;
let currentTabUrl = "";
let rawPageData: PageData | null = null;
let scoredData: ScoredPageData | null = null;
const selectedImageIndices = new Set<number>();
let serpMode: "desktop" | "mobile" = "desktop";
let linkCheckResults = new Map<string, LinkCheckResult>();
let showOnlyBrokenLinks = false;
let geoData: TechFilesAndGeoResult | null = null;
let geoLoadedForUrl = "";

const $ = <T extends HTMLElement = HTMLElement>(id: string): T | null =>
  document.getElementById(id) as T | null;

function esc(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function t() {
  return I18N[currentLang];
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
  const d = t();
  document.documentElement.lang = currentLang;

  const setText = (id: string, val: string) => {
    const el = $(id);
    if (el) el.textContent = val;
  };
  const setSec = (id: string, ico: string, val: string) => {
    const el = $(id);
    if (el) el.innerHTML = `${ico}<span>${esc(val)}</span>`;
  };

  setText("logo-sub", d.logo_sub);
  setText("btn-lang", currentLang === "es" ? "EN" : "ES");
  setText("dark-label", currentTheme === "dark" ? d.btn_dark_off : d.btn_dark_on);
  setText("tab-resumen", d.tab_resumen);
  setText("tab-tech", d.tab_tech);
  setText("tab-seo", d.tab_seo);
  setText("tab-serp", d.tab_serp);
  setText("tab-schema", d.tab_schema);
  setText("tab-contenido", d.tab_contenido);
  setText("tab-links", d.tab_links);
  setText("tab-seguridad", d.tab_seguridad);
  setText("tab-diseno", d.tab_diseno);
  setText("tab-medios", d.tab_medios);
  setText("tab-sol-txt", d.tab_sol);

  setText("cta-title", d.cta_title);
  setText("cta-sub", d.cta_sub);
  setText("sl-tech", d.stat_tech);
  setText("sl-links", d.stat_links);
  setText("sl-schema", d.stat_schema);
  setText("btn-pdf-txt", d.btn_pdf);
  setText("btn-copy-txt", d.btn_copy);
  setText("pdf-ok-txt", d.pdf_ok);

  setSec("sec-alertas", icons.alert(13), d.sec_alertas);
  setSec("sec-hosting", icons.globe(13), d.sec_hosting);
  setText("sec-meta-basic", d.sec_meta_basic);
  setText("sec-og", d.sec_og);
  setText("sec-tw", d.sec_tw);
  setText("sec-schema-tipos", d.sec_schema_tipos);
  setText("sec-schema-code", d.sec_schema_code);
  setText("sec-cont-perf", d.sec_cont_perf);
  setText("sec-cont-page", d.sec_cont_page);
  setText("sec-a11y", d.sec_a11y);
  setText("sec-cont-img", d.sec_cont_img);
  setText("sec-links-list", d.sec_links_list);
  setText("sec-serp-google", d.sec_serp_google);
  setText("sec-serp-social", d.sec_serp_social);
  setText("lbl-serp-title", d.lbl_serp_title);
  setText("lbl-serp-desc", d.lbl_serp_desc);
  setText("sec-tech-files", d.sec_tech_files);
  setText("sec-ai-bots", d.sec_ai_bots);
  setText("sec-sec-headers", d.sec_sec_headers);
  setText("btn-check-links", d.btn_check_links);
  setSec("sec-palette", icons.palette(13), d.sec_palette);
  setText("btn-copy-css", d.btn_copy_css);
  setText("sec-fonts", d.sec_fonts);
  setText("cap-title", d.cap_title);
  setText("cap-sub", d.cap_sub);
  setText("txt-cap-vis", d.cap_visible);
  setText("txt-cap-full", d.cap_full);
  setSec("sec-media-imgs", icons.image(13), d.sec_media_imgs);
  setText("lbl-img-fmt", d.lbl_img_fmt);
  setText("btn-sel-all", d.btn_sel_all);
  setText("btn-sel-none", d.btn_sel_none);
  updateBatchDownloadLabel();
  setSec("sec-rec", icons.wrench(13), d.sec_rec);
}

function scorePage(data: PageData): ScoredPageData {
  const tr = t();
  const firstH1 = data.h1s[0] || "";
  const h1Len = firstH1.length;
  const score = calculateSeoScore({
    title: data.title,
    desc: data.desc,
    canonical: data.canonical,
    robots: data.robots,
    h1Count: data.h1s.length,
    firstH1,
    og_title: data.og_title,
    og_desc: data.og_desc,
    og_image: data.og_image,
    og_url: data.og_url,
    tw_card: data.tw_card,
    tw_title: data.tw_title,
    tw_desc: data.tw_desc,
    schemaCount: data.schemaTypes.length,
    isHttps: data.security.isHttps,
  });

  const tl = data.title.length;
  const dl = data.desc.length;
  const alerts: AlertItem[] = [];

  if (data.title && tl >= 30 && tl <= 65) alerts.push({ m: tr.al_title_ok.replace("{n}", String(tl)), t: "ok" });
  else if (data.title) alerts.push({ m: tr.al_title_warn.replace("{n}", String(tl)), t: "warn" });
  else alerts.push({ m: tr.al_title_err, t: "err" });

  if (data.desc && dl >= 80 && dl <= 165) alerts.push({ m: tr.al_desc_ok.replace("{n}", String(dl)), t: "ok" });
  else if (data.desc) alerts.push({ m: tr.al_desc_warn.replace("{n}", String(dl)), t: "warn" });
  else alerts.push({ m: tr.al_desc_err, t: "err" });

  if (data.h1s.length === 1) {
    if (h1Len < H1_MIN_LEN) alerts.push({ m: tr.al_h1_short.replace("{n}", String(h1Len)), t: "warn" });
    else if (h1Len > H1_MAX_LEN) alerts.push({ m: tr.al_h1_long.replace("{n}", String(h1Len)), t: "warn" });
    else alerts.push({ m: tr.al_h1_ok.replace("{n}", String(h1Len)), t: "ok" });
  } else if (data.h1s.length > 1) {
    alerts.push({ m: tr.al_h1_warn.replace("{n}", String(data.h1s.length)), t: "warn" });
  } else {
    alerts.push({ m: tr.al_h1_err, t: "err" });
  }

  if (!isIndexable(data.robots)) alerts.push({ m: tr.al_noindex_err, t: "err" });
  alerts.push(data.canonical ? { m: tr.al_canon_ok, t: "ok" } : { m: tr.al_canon_warn, t: "warn" });
  alerts.push(data.security.isHttps ? { m: tr.al_https_ok, t: "ok" } : { m: tr.al_https_err, t: "err" });
  alerts.push(
    data.schemaTypes.length
      ? { m: tr.al_schema_ok.replace("{types}", data.schemaTypes.slice(0, 3).join(", ")), t: "ok" }
      : { m: tr.al_schema_warn, t: "warn" }
  );
  alerts.push(data.og_image ? { m: tr.al_og_ok, t: "ok" } : { m: tr.al_og_warn, t: "warn" });
  if (data.images.sinAlt > 0) alerts.push({ m: tr.al_alt_warn.replace("{n}", String(data.images.sinAlt)), t: "warn" });
  else if (data.images.total > 0) alerts.push({ m: tr.al_alt_ok, t: "ok" });

  const nf = tr.not_found;
  const lenStatus = (v: string, min: number, max: number): "ok" | "warn" | "err" =>
    !v ? "err" : v.length < min || v.length > max ? "warn" : "ok";

  const seo: Record<string, SeoField> = {
    title: { v: data.title || nf, l: tl, s: lenStatus(data.title, 30, 65), h: tr.h_title },
    desc: { v: data.desc || nf, l: dl, s: lenStatus(data.desc, 80, 165), h: tr.h_desc },
    canonical: { v: data.canonical || nf, s: data.canonical ? "ok" : "warn", h: tr.h_canonical },
    robots: {
      v: data.robots || "index, follow",
      s: isIndexable(data.robots) ? "ok" : "err",
      h: tr.h_robots,
    },
    h1: {
      v: firstH1 || nf,
      l: h1Len,
      s:
        data.h1s.length === 0
          ? "err"
          : data.h1s.length > 1 || h1Len < H1_MIN_LEN || h1Len > H1_MAX_LEN
            ? "warn"
            : "ok",
      h: tr.h_h1,
    },
    og_title: { v: data.og_title || nf, s: data.og_title ? "ok" : "warn", h: tr.h_og_title },
    og_desc: { v: data.og_desc || nf, s: data.og_desc ? "ok" : "warn", h: tr.h_og_desc },
    og_image: { v: data.og_image || nf, s: data.og_image ? "ok" : "warn", h: tr.h_og_image },
    og_url: { v: data.og_url || nf, s: data.og_url ? "ok" : "warn", h: tr.h_og_url },
    tw_card: { v: data.tw_card || nf, s: data.tw_card ? "ok" : "warn", h: tr.h_tw_card },
    tw_title: { v: data.tw_title || nf, s: data.tw_title ? "ok" : "warn", h: tr.h_tw_title },
    tw_desc: { v: data.tw_desc || nf, s: data.tw_desc ? "ok" : "warn", h: tr.h_tw_desc },
  };

  return {
    ...data,
    score,
    alerts,
    seo,
    activeRecs: buildRecKeys(data),
    platform: detectPlatform(data.technologies),
  };
}

function mkSR(label: string, field?: SeoField): string {
  if (!field) return "";
  const tr = t();
  const cls = field.s === "ok" ? "b-ok" : field.s === "warn" ? "b-warn" : "b-err";
  const txt = field.s === "ok" ? tr.ok : field.s === "warn" ? tr.warn : tr.missing;
  const ch = typeof field.l === "number" && field.l > 0 ? ` (${field.l})` : "";
  return `<div class="sr">
    <div style="flex:1;min-width:0">
      <div class="sr-key">${esc(label)}</div>
      <div class="sr-val">${esc(field.v)}${ch}</div>
      <div class="sr-hint">${esc(field.h)}</div>
    </div>
    <span class="badge ${cls}">${esc(txt)}</span>
  </div>`;
}

function render(d: ScoredPageData): void {
  const tr = t();
  const s = d.score;
  const col = s >= 80 ? "var(--ok-solid)" : s >= 50 ? "var(--warn-solid)" : "var(--err-solid)";
  const circ = 2 * Math.PI * 26;

  const snum = $("snum");
  const sdesc = $("sdesc");
  const ring = $("ring");
  const surl = $("surl");
  if (snum) {
    snum.textContent = String(s);
    snum.style.color = col;
  }
  if (sdesc) {
    sdesc.textContent =
      s >= 80 ? tr.s_excellent : s >= 60 ? tr.s_good : s >= 40 ? tr.s_improve : tr.s_urgent;
  }
  if (ring) {
    ring.style.strokeDashoffset = String(circ * (1 - s / 100));
    ring.style.stroke = col;
  }
  try {
    if (surl) surl.textContent = new URL(d.pageUrl).hostname;
  } catch {
    // ignore
  }

  const totalTech = Object.values(d.technologies).reduce((acc, arr) => acc + arr.length, 0);
  const stTech = $("st-tech");
  const stLinks = $("st-links");
  const stSchema = $("st-schema");
  if (stTech) stTech.textContent = String(totalTech);
  if (stLinks) stLinks.textContent = String(d.linksTotal);
  if (stSchema) stSchema.textContent = String(d.schemaTypes.length);

  // Hosting & Domain card
  const hostGrid = $("hosting-grid");
  if (hostGrid) {
    const h = d.hosting;
    hostGrid.innerHTML =
      `<div class="host-item">
        <div class="host-lbl">${esc(tr.host_provider)}</div>
        <div class="host-val">${esc(h?.hostingProvider || tr.not_found)}</div>
        <div class="host-sub">${esc([h?.ip, h?.asn, h?.location].filter(Boolean).join(" · ") || "—")}</div>
      </div>` +
      `<div class="host-item">
        <div class="host-lbl">${esc(tr.host_registrar)}</div>
        <div class="host-val">${esc(h?.registrar || tr.not_found)}</div>
        <div class="host-sub">${esc(h?.expiresDate ? `${tr.host_expires}: ${h.expiresDate}` : h?.nameservers?.slice(0, 2).join(", ") || "—")}</div>
      </div>`;
  }

  // Alerts (ordered by urgency: errors first, then warnings, then ok)
  const alertsEl = $("alerts");
  if (alertsEl) {
    const order = { err: 0, warn: 1, ok: 2 };
    const sortedAlerts = [...d.alerts].sort((a, b) => order[a.t] - order[b.t]);
    alertsEl.innerHTML = sortedAlerts
      .map((a) => {
        const cls = a.t === "ok" ? "ic-ok" : a.t === "warn" ? "ic-warn" : "ic-err";
        const rowCls = a.t === "ok" ? "row-ok" : a.t === "warn" ? "row-warn" : "row-err";
        const ic = a.t === "ok" ? icons.check(11) : a.t === "warn" ? "!" : icons.x(11);
        const tag =
          a.t === "err"
            ? `<span class="badge b-err">${esc(tr.badge_critical)}</span>`
            : a.t === "warn"
              ? `<span class="badge b-warn">${esc(tr.warn)}</span>`
              : "";
        return `<div class="ai ${rowCls}"><div class="ai-dot ${cls}">${ic}</div><div class="ai-msg">${esc(a.m)}</div>${tag}</div>`;
      })
      .join("");
  }

  // Tech
  const techEl = $("tech");
  if (techEl) {
    let html = "";
    for (const sec of TECH_SECTIONS) {
      const items = d.technologies[sec.key] || [];
      if (!items.length) continue;
      html += `<div class="sec">${esc(currentLang === "en" ? sec.label_en : sec.label_es)} (${items.length})</div>`;
      html += items
        .map((item) => {
          const desc = getTechDesc(item.name, currentLang);
          return `<div class="tc">
            <div>
              <div class="tc-head">
                <span class="tc-name">${esc(item.name)}</span>
                ${item.version ? `<span class="tc-ver">v${esc(item.version)}</span>` : ""}
              </div>
              ${desc ? `<div class="tc-desc">${esc(desc)}</div>` : ""}
            </div>
            <span class="badge b-neutral">${esc(item.confidence)}</span>
          </div>`;
        })
        .join("");
    }
    techEl.innerHTML = html || `<div class="legend">${esc(tr.no_tech)}</div>`;
  }

  // SEO
  const seoBasic = $("seo-basic");
  if (seoBasic) {
    let html =
      mkSR("Title", d.seo.title) +
      mkSR("Meta Description", d.seo.desc) +
      mkSR("Canonical", d.seo.canonical) +
      mkSR("Robots", d.seo.robots) +
      mkSR("H1", d.seo.h1);

    if (d.headingsDetail.h1.length > 0) {
      html += `<div class="sub-box"><div class="sub-box-title">${esc(tr.h1_found)}</div>`;
      d.headingsDetail.h1.forEach((h, i) => {
        html += `<div class="sub-row"><span class="badge b-neutral">#${i + 1}</span><span style="flex:1;word-break:break-word">${esc(h.text)}</span><span class="num" style="color:var(--ink-3)">${h.chars}</span></div>`;
      });
      html += `</div>`;
    }
    seoBasic.innerHTML = html;
  }

  const seoOg = $("seo-og");
  if (seoOg) {
    seoOg.innerHTML =
      mkSR("og:title", d.seo.og_title) +
      mkSR("og:description", d.seo.og_desc) +
      mkSR("og:image", d.seo.og_image) +
      mkSR("og:url", d.seo.og_url);
  }
  const seoTw = $("seo-tw");
  if (seoTw) {
    seoTw.innerHTML =
      mkSR("twitter:card", d.seo.tw_card) +
      mkSR("twitter:title", d.seo.tw_title) +
      mkSR("twitter:description", d.seo.tw_desc);
  }

  // Schema
  const scTypes = $("sc-types");
  const scCode = $("sc-code");
  if (scTypes) {
    scTypes.innerHTML = d.schemaTypes.length
      ? d.schemaTypes.map((tp) => `<span class="badge b-accent">${esc(tp)}</span>`).join("")
      : `<span class="badge b-neutral">${esc(tr.no_schema)}</span>`;
  }
  if (scCode) {
    scCode.textContent = d.schemaData.length
      ? JSON.stringify(d.schemaData.length === 1 ? d.schemaData[0] : d.schemaData, null, 2)
      : tr.no_schema_data;
  }

  // Performance (Core Web Vitals + Resource Weight) + Content + Accessibility (a11y)
  const perfGrid = $("perf-grid");
  const fmtMs = (n?: number) => (n && n > 0 ? `${n >= 1000 ? (n / 1000).toFixed(2) + "s" : n + "ms"}` : "—");
  const fmtBytes = (b: number) =>
    b >= 1024 * 1024 ? `${(b / (1024 * 1024)).toFixed(2)} MB` : `${Math.round(b / 1024)} KB`;

  if (perfGrid) {
    const p = d.performance;
    const ttfbCol = p.ttfb === 0 ? "" : p.ttfb <= 800 ? "color:var(--ok)" : p.ttfb <= 1800 ? "color:var(--warn)" : "color:var(--err)";
    const fcpCol = !p.fcp ? "" : p.fcp <= 1800 ? "color:var(--ok)" : p.fcp <= 3000 ? "color:var(--warn)" : "color:var(--err)";
    const lcpCol = !p.lcp ? "" : p.lcp <= 2500 ? "color:var(--ok)" : p.lcp <= 4000 ? "color:var(--warn)" : "color:var(--err)";
    const clsCol = p.cls === undefined ? "" : p.cls <= 0.1 ? "color:var(--ok)" : p.cls <= 0.25 ? "color:var(--warn)" : "color:var(--err)";

    perfGrid.innerHTML =
      `<div class="cb"><div class="cv num" style="${ttfbCol}">${fmtMs(p.ttfb)}</div><div class="cl">${esc(tr.perf_ttfb)}</div><div class="cd">&lt;800ms</div></div>` +
      `<div class="cb"><div class="cv num" style="${fcpCol}">${fmtMs(p.fcp)}</div><div class="cl">FCP</div><div class="cd">&lt;1.8s</div></div>` +
      `<div class="cb"><div class="cv num" style="${lcpCol}">${fmtMs(p.lcp ?? p.domContentLoaded)}</div><div class="cl">${p.lcp ? "LCP" : esc(tr.perf_dcl)}</div><div class="cd">${p.lcp ? "&lt;2.5s" : esc(tr.perf_load) + ": " + fmtMs(p.loadTime)}</div></div>` +
      `<div class="cb"><div class="cv num" style="${clsCol}">${p.cls !== undefined ? p.cls.toFixed(3) : p.resourceCount}</div><div class="cl">${p.cls !== undefined ? "CLS" : esc(tr.perf_res)}</div><div class="cd">${p.cls !== undefined ? "&lt;0.10" : fmtMs(p.loadTime)}</div></div>`;
  }

  const weightCard = $("weight-card");
  if (weightCard) {
    const tb = d.performance.transferBytes;
    if (tb && tb.total > 0) {
      const pct = (v: number) => Math.max(0, (v / tb.total) * 100).toFixed(1);
      const isEn = currentLang === "en";
      weightCard.style.display = "block";
      weightCard.innerHTML =
        `<div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;font-weight:700;color:var(--ink)">` +
        `<span>${isEn ? "Transferred Page Weight" : "Peso transferido de recursos"} (${d.performance.resourceCount} ${esc(tr.perf_res.toLowerCase())})</span>` +
        `<span class="num">${fmtBytes(tb.total)} · ${esc(tr.perf_load)}: ${fmtMs(d.performance.loadTime)}</span></div>` +
        `<div class="weight-bar">` +
        `<div style="width:${pct(tb.img)}%;background:#2563eb" title="Images"></div>` +
        `<div style="width:${pct(tb.js)}%;background:#d97706" title="JS"></div>` +
        `<div style="width:${pct(tb.css)}%;background:#16a34a" title="CSS"></div>` +
        `<div style="width:${pct(tb.font)}%;background:#9333ea" title="Fonts"></div>` +
        `<div style="width:${pct(tb.other)}%;background:#6b7280" title="Other"></div>` +
        `</div>` +
        `<div class="weight-legend">` +
        `<span><span class="weight-dot" style="background:#2563eb"></span>${isEn ? "Img" : "Img"}: <strong>${fmtBytes(tb.img)}</strong></span>` +
        `<span><span class="weight-dot" style="background:#d97706"></span>JS: <strong>${fmtBytes(tb.js)}</strong></span>` +
        `<span><span class="weight-dot" style="background:#16a34a"></span>CSS: <strong>${fmtBytes(tb.css)}</strong></span>` +
        `<span><span class="weight-dot" style="background:#9333ea"></span>${isEn ? "Fonts" : "Fuentes"}: <strong>${fmtBytes(tb.font)}</strong></span>` +
        `<span><span class="weight-dot" style="background:#6b7280"></span>${isEn ? "Other" : "Otros"}: <strong>${fmtBytes(tb.other)}</strong></span>` +
        `</div>`;
    } else {
      weightCard.style.display = "none";
    }
  }

  const contGrid = $("cont-grid");
  if (contGrid) {
    contGrid.innerHTML =
      `<div class="cb"><div class="cv num">${d.wordCount.toLocaleString()}</div><div class="cl">${esc(tr.cont_words)}</div><div class="cd">${esc(tr.cont_words_h)}</div></div>` +
      `<div class="cb"><div class="cv num">${d.h2count}</div><div class="cl">${esc(tr.cont_h2)}</div><div class="cd">${esc(tr.cont_h2_h)}</div></div>` +
      `<div class="cb"><div class="cv num">${d.h3count}</div><div class="cl">${esc(tr.cont_h3)}</div><div class="cd">${esc(tr.cont_h3_h)}</div></div>` +
      `<div class="cb"><div class="cv num">${d.images.total}</div><div class="cl">${esc(tr.cont_imgs)}</div><div class="cd">${esc(tr.cont_imgs_h)}</div></div>`;
  }

  const a11yEl = $("a11y-checks");
  if (a11yEl && d.a11y) {
    const a = d.a11y;
    const isEn = currentLang === "en";
    const rows: Array<{ l: string; v: string; s: "ok" | "warn" | "err" }> = [
      {
        l: isEn ? "Accessibility Score" : "Puntuación de Accesibilidad",
        v: `${a.score} / 100`,
        s: a.score >= 85 ? "ok" : a.score >= 60 ? "warn" : "err",
      },
      {
        l: isEn ? "Heading hierarchy skips" : "Saltos en jerarquía de encabezados",
        v: a.headingSkips.length ? a.headingSkips.join(", ") : isEn ? "Clean hierarchy" : "Jerarquía correcta",
        s: a.headingSkips.length === 0 ? "ok" : "warn",
      },
      {
        l: isEn ? "Buttons without accessible label" : "Botones sin texto ni aria-label",
        v: String(a.buttonsWithoutLabel),
        s: a.buttonsWithoutLabel === 0 ? "ok" : "warn",
      },
      {
        l: isEn ? "Form inputs without <label>" : "Campos de formulario sin <label>",
        v: String(a.inputsWithoutLabel),
        s: a.inputsWithoutLabel === 0 ? "ok" : "warn",
      },
      {
        l: isEn ? "Empty links (no text/alt)" : "Enlaces vacíos (sin texto ni alt)",
        v: String(a.linksWithoutText),
        s: a.linksWithoutText === 0 ? "ok" : "warn",
      },
    ];
    a11yEl.innerHTML = rows
      .map(
        (r) =>
          `<div class="sr"><div style="flex:1;min-width:0"><div class="sr-key">${esc(r.l)}</div><div class="sr-val">${esc(r.v)}</div></div><span class="badge ${r.s === "ok" ? "b-ok" : r.s === "warn" ? "b-warn" : "b-err"}">${esc(r.s === "ok" ? tr.ok : r.s === "warn" ? tr.warn : tr.missing)}</span></div>`
      )
      .join("");
  }

  const contChecks = $("cont-checks");
  if (contChecks) {
    const checks: Array<{ l: string; v: string; s: "ok" | "warn" | "err"; h: string }> = [
      { l: tr.chk_alt, v: `${d.images.sinAlt}`, s: d.images.sinAlt === 0 ? "ok" : "warn", h: tr.chk_h_alt },
      { l: tr.chk_webp, v: `${d.images.webp} / ${d.images.total}`, s: d.images.webp > 0 || d.images.total === 0 ? "ok" : "warn", h: tr.chk_h_webp },
      { l: tr.chk_lazy, v: `${d.images.lazy}`, s: d.images.lazy > 0 || d.images.total < 4 ? "ok" : "warn", h: tr.chk_h_lazy },
      { l: tr.chk_dims, v: `${d.images.missingDimensions}`, s: d.images.missingDimensions === 0 ? "ok" : "warn", h: tr.chk_h_dims },
      { l: tr.chk_https, v: d.security.isHttps ? tr.chk_active : tr.chk_no, s: d.security.isHttps ? "ok" : "err", h: tr.chk_h_https },
      { l: tr.chk_viewport, v: d.security.hasViewport ? tr.chk_yes : tr.chk_no2, s: d.security.hasViewport ? "ok" : "warn", h: tr.chk_h_viewport },
      { l: tr.chk_lang, v: d.security.htmlLang || tr.chk_no, s: d.security.htmlLang ? "ok" : "warn", h: tr.chk_h_lang },
      { l: tr.chk_hreflang, v: d.security.hasHreflang ? tr.chk_yes : tr.chk_no2, s: d.security.hasHreflang ? "ok" : "warn", h: tr.chk_h_hreflang },
      { l: tr.chk_favicon, v: d.security.hasFavicon ? tr.chk_yes : tr.chk_no2, s: d.security.hasFavicon ? "ok" : "warn", h: tr.chk_h_favicon },
      { l: tr.chk_cookies, v: d.security.hasCookiePolicy ? tr.chk_yes : tr.chk_no2, s: d.security.hasCookiePolicy ? "ok" : "warn", h: tr.chk_h_cookies },
      { l: tr.chk_privacy, v: d.security.hasPrivacy ? tr.chk_yes : tr.chk_no2, s: d.security.hasPrivacy ? "ok" : "warn", h: tr.chk_h_privacy },
    ];
    let html = checks
      .map(
        (c) =>
          `<div class="sr"><div style="flex:1;min-width:0"><div class="sr-key">${esc(c.l)}</div><div class="sr-val">${esc(c.v)}</div><div class="sr-hint">${esc(c.h)}</div></div><span class="badge ${c.s === "ok" ? "b-ok" : c.s === "warn" ? "b-warn" : "b-err"}">${esc(c.s === "ok" ? tr.ok : c.s === "warn" ? tr.warn : tr.missing)}</span></div>`
      )
      .join("");

    if (d.images.sinAlt > 0 && d.images.sinAltList.length > 0) {
      html += `<div class="sub-box"><div class="sub-box-title">${esc(tr.imgs_no_alt_title)}</div>`;
      html += d.images.sinAltList
        .map((img) => `<div class="sub-row" style="font-family:var(--font-mono);font-size:10.5px;word-break:break-all">${esc(img.src || "(no src)")}</div>`)
        .join("");
      if (d.images.sinAlt > d.images.sinAltList.length) {
        html += `<div class="sub-row" style="color:var(--ink-3)">… ${esc(tr.and_more.replace("{n}", String(d.images.sinAlt - d.images.sinAltList.length)))}</div>`;
      }
      html += `</div>`;
    }
    if (d.images.missingDimensions > 0 && d.images.missingDimensionsList && d.images.missingDimensionsList.length > 0) {
      const isEn = currentLang === "en";
      const clsTitle = isEn
        ? "Images missing HTML width/height (CLS) — add explicit attributes:"
        : "Imágenes sin width/height HTML (CLS) — agrega los atributos:";
      html += `<div class="sub-box"><div class="sub-box-title">${esc(clsTitle)}</div>`;
      html += d.images.missingDimensionsList
        .map((img) => {
          const hint =
            img.width > 0 && img.height > 0
              ? `<span class="badge b-neutral" style="font-family:var(--font-mono);font-size:10px">width="${img.width}" height="${img.height}"</span>`
              : "";
          return `<div class="sub-row" style="align-items:center;justify-content:space-between;gap:8px"><span style="font-family:var(--font-mono);font-size:10.5px;word-break:break-all;flex:1">${esc(img.src || "(no src)")}</span>${hint}</div>`;
        })
        .join("");
      if (d.images.missingDimensions > d.images.missingDimensionsList.length) {
        html += `<div class="sub-row" style="color:var(--ink-3)">… ${esc(tr.and_more.replace("{n}", String(d.images.missingDimensions - d.images.missingDimensionsList.length)))}</div>`;
      }
      html += `</div>`;
    }
    contChecks.innerHTML = html;
  }

  // Links + Broken Link Checker
  const ls = $("ls");
  if (ls) {
    ls.innerHTML =
      `<div class="lb"><div class="lv num">${d.linksInternalTotal}</div><div class="ll">${esc(tr.lnk_internos)}</div></div>` +
      `<div class="lb"><div class="lv num">${d.linksExternalTotal}</div><div class="ll">${esc(tr.lnk_externos)}</div></div>` +
      `<div class="lb"><div class="lv num">${d.linksTotal}</div><div class="ll">${esc(tr.lnk_total)}</div></div>`;
  }
  renderLinksList(d);

  // SERP & Social Preview
  const serpTitleIn = $<HTMLInputElement>("serp-edit-title");
  const serpDescIn = $<HTMLInputElement>("serp-edit-desc");
  if (serpTitleIn && serpTitleIn.dataset.url !== d.pageUrl) {
    serpTitleIn.value = d.title;
    serpTitleIn.dataset.url = d.pageUrl;
  }
  if (serpDescIn && serpDescIn.dataset.url !== d.pageUrl) {
    serpDescIn.value = d.desc;
    serpDescIn.dataset.url = d.pageUrl;
  }
  renderSerpPreview(d);

  // Security Headers & GEO / AI Readiness
  renderSecurityAndGeo(d);

  // Design Module: Color Palette & Typography
  const swatchGrid = $("swatch-grid");
  const fontsList = $("fonts-list");
  if (swatchGrid) {
    const colors = d.design?.colors || [];
    const roleLabel = (role: "bg" | "text" | "accent") =>
      currentLang === "en"
        ? role === "accent"
          ? "Accent"
          : role === "text"
            ? "Text"
            : "Surface"
        : role === "accent"
          ? "Acento"
          : role === "text"
            ? "Texto"
            : "Fondo";
    swatchGrid.innerHTML = colors.length
      ? colors
          .map(
            (c) => `<button class="swatch" data-hex="${esc(c.hex)}" title="${esc(c.rgb)}">
              <span class="swatch-color" style="background:${esc(c.hex)}"></span>
              <span style="min-width:0">
                <div class="swatch-hex">${esc(c.hex)}</div>
                <div class="swatch-role">${esc(roleLabel(c.role))}</div>
              </span>
            </button>`
          )
          .join("")
      : `<div style="grid-column:1/-1;color:var(--ink-3);font-size:12px">${esc(tr.no_colors)}</div>`;

    swatchGrid.querySelectorAll<HTMLButtonElement>(".swatch").forEach((btn) => {
      btn.addEventListener("click", () => {
        const hex = btn.dataset.hex || "";
        if (!hex) return;
        navigator.clipboard.writeText(hex).then(() => {
          const hexEl = btn.querySelector(".swatch-hex");
          if (hexEl) {
            hexEl.textContent = tr.copied;
            setTimeout(() => {
              hexEl.textContent = hex;
            }, 1200);
          }
        });
      });
    });
  }

  if (fontsList) {
    const fonts = d.design?.fonts || [];
    fontsList.innerHTML = fonts.length
      ? fonts
          .map(
            (f) => `<div class="font-row">
              <div>
                <div class="font-name">${esc(f.family)}</div>
                <div class="font-meta">${esc(f.size)} · weight ${esc(f.weight)}</div>
              </div>
              <span class="badge b-neutral">${esc(f.usage === "heading" ? tr.font_heading : tr.font_body)}</span>
            </div>`
          )
          .join("")
      : `<div class="font-row" style="color:var(--ink-3)">${esc(tr.no_fonts)}</div>`;
  }

  // Media Module: Images Gallery with Multi-Select & Multi-Format Download
  const imgGrid = $("img-grid");
  const batchBar = $("img-batch-bar");
  if (imgGrid) {
    const imgs = d.mediaImages || [];
    selectedImageIndices.clear();
    if (batchBar) batchBar.style.display = imgs.length > 0 ? "flex" : "none";
    updateBatchDownloadLabel();

    const dlLabel = tr.btn_dl_one;
    imgGrid.innerHTML = imgs.length
      ? imgs
          .map(
            (img, idx) => `<div class="img-card" data-card-idx="${idx}">
              <div class="img-thumb-wrap" data-toggle-idx="${idx}">
                <input type="checkbox" class="img-check" data-chk-idx="${idx}" aria-label="Select image ${idx + 1}" />
                <img class="img-thumb" data-thumb-idx="${idx}" src="${esc(img.src)}" alt="${esc(img.alt)}" loading="lazy" />
                <span class="img-ext">${esc(img.ext)}</span>
              </div>
              <div class="img-foot">
                <span class="img-dim" data-dim-idx="${idx}">${img.width && img.height ? `${img.width}×${img.height}` : "—"}</span>
                <button class="btn-dl-img" data-img-idx="${idx}">${icons.download(11)}<span>${esc(dlLabel)}</span></button>
              </div>
            </div>`
          )
          .join("")
      : `<div style="grid-column:1/-1;color:var(--ink-3);font-size:12px;padding:10px 0">${esc(tr.no_media_imgs)}</div>`;

    // Populate real natural dimensions once each thumbnail finishes loading
    imgGrid.querySelectorAll<HTMLImageElement>(".img-thumb").forEach((thumb) => {
      const idx = Number(thumb.dataset.thumbIdx);
      const updateDim = () => {
        if (thumb.naturalWidth > 0 && thumb.naturalHeight > 0) {
          const dimEl = imgGrid.querySelector<HTMLElement>(`.img-dim[data-dim-idx="${idx}"]`);
          if (dimEl) dimEl.textContent = `${thumb.naturalWidth}×${thumb.naturalHeight}`;
          if (imgs[idx]) {
            imgs[idx].width = thumb.naturalWidth;
            imgs[idx].height = thumb.naturalHeight;
          }
        }
      };
      if (thumb.complete) updateDim();
      else thumb.addEventListener("load", updateDim, { once: true });
    });

    const setCardSelected = (idx: number, selected: boolean) => {
      if (selected) selectedImageIndices.add(idx);
      else selectedImageIndices.delete(idx);
      const card = imgGrid.querySelector<HTMLElement>(`.img-card[data-card-idx="${idx}"]`);
      const chk = imgGrid.querySelector<HTMLInputElement>(`.img-check[data-chk-idx="${idx}"]`);
      if (card) card.classList.toggle("selected", selected);
      if (chk) chk.checked = selected;
      updateBatchDownloadLabel();
    };

    imgGrid.querySelectorAll<HTMLInputElement>(".img-check").forEach((chk) => {
      chk.addEventListener("click", (e) => e.stopPropagation());
      chk.addEventListener("change", () => {
        const idx = Number(chk.dataset.chkIdx);
        setCardSelected(idx, chk.checked);
      });
    });

    imgGrid.querySelectorAll<HTMLElement>(".img-thumb-wrap").forEach((wrap) => {
      wrap.addEventListener("click", () => {
        const idx = Number(wrap.dataset.toggleIdx);
        setCardSelected(idx, !selectedImageIndices.has(idx));
      });
    });

    imgGrid.querySelectorAll<HTMLButtonElement>(".btn-dl-img").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const idx = Number(btn.dataset.imgIdx);
        const item = imgs[idx];
        if (!item) return;
        const fmt = ($<HTMLSelectElement>("img-format")?.value || "original") as ImageExportFormat;
        const origHtml = btn.innerHTML;
        btn.disabled = true;
        btn.textContent = "…";
        try {
          await downloadConvertedImage(item.src, fmt);
          btn.textContent = "✓";
          setTimeout(() => {
            btn.innerHTML = origHtml;
            btn.disabled = false;
          }, 1200);
        } catch {
          btn.textContent = "Err";
          setTimeout(() => {
            btn.innerHTML = origHtml;
            btn.disabled = false;
          }, 1500);
        }
      });
    });
  }

  // Solutions
  const ctx = $("tech-context");
  const ctxTxt = $("tech-context-txt");
  if (ctx && ctxTxt) {
    ctxTxt.innerHTML = `${esc(tr.tech_context)} <strong>${esc(platformLabel(d.platform, currentLang))}</strong>`;
    ctx.style.display = "flex";
  }

  const recList = $("rec-list");
  if (recList) {
    if (d.activeRecs.length === 0) {
      recList.innerHTML = `<div class="legend" style="color:var(--ok);border-color:var(--ok)">${esc(tr.no_issues)}</div>`;
    } else {
      recList.innerHTML = d.activeRecs
        .map((key, idx) => {
          const pri = REC_PRIORITY[key] || "low";
          const priCls = pri === "critical" ? "b-err" : pri === "high" ? "b-warn" : pri === "medium" ? "b-accent" : "b-neutral";
          const priLbl =
            pri === "critical" ? tr.pri_critical : pri === "high" ? tr.pri_high : pri === "medium" ? tr.pri_medium : tr.pri_low;
          const steps = getSolutionSteps(key, d.platform, currentLang);
          return `<div class="rec-card">
            <div class="rec-header">
              <span class="rec-num num">${idx + 1}</span>
              <div class="rec-title-wrap">
                <span class="rec-title">${esc(tr.rec_titles[key] || key)}</span>
                <span class="badge ${priCls}">${esc(priLbl)}</span>
              </div>
            </div>
            ${steps.length ? `<ol class="rec-steps">${steps.map((st) => `<li>${esc(st)}</li>`).join("")}</ol>` : ""}
          </div>`;
        })
        .join("");
    }
  }

  const tabSol = $("tab-soluciones");
  if (tabSol) tabSol.classList.toggle("has-issues", d.activeRecs.length > 0);
}

function renderLinksList(d: ScoredPageData): void {
  const ll = $("ll");
  if (!ll) return;
  const tr = t();
  const list = showOnlyBrokenLinks
    ? d.links.filter((l) => {
        const res = l.fullUrl ? linkCheckResults.get(l.fullUrl) : undefined;
        return res && !res.ok;
      })
    : d.links;

  const rows = list
    .map((l) => {
      const chk = l.fullUrl ? linkCheckResults.get(l.fullUrl) : undefined;
      let statusBadge = "";
      if (chk) {
        if (chk.protected) {
          const tip = currentLang === "en" ? "Site blocks automated link checks (link usually works in browser)" : "El sitio bloquea verificadores automáticos (suele funcionar normal)";
          statusBadge = `<span class="badge b-warn" title="${esc(tip)}">${chk.status} · Anti-bot</span>`;
        } else {
          const cls = chk.ok ? "b-ok" : "b-err";
          const lbl = chk.status > 0 ? String(chk.status) : "ERR";
          statusBadge = `<span class="badge ${cls}">${lbl}</span>`;
        }
      }
      const relLow = (l.rel || "").toLowerCase();
      const relBadge = relLow.includes("sponsored")
        ? `<span class="badge b-warn">sponsored</span>`
        : relLow.includes("nofollow")
          ? `<span class="badge b-neutral">nofollow</span>`
          : "";
      return `<div class="li">
        <span class="badge ${l.type === "interno" ? "b-neutral" : "b-accent"}">${esc(l.type === "interno" ? tr.lnk_int : tr.lnk_ext)}</span>
        <span class="li-url" title="${esc(l.fullUrl || l.url)}">${esc(l.url)}</span>
        ${relBadge}${statusBadge}
      </div>`;
    })
    .join("");

  const note =
    !showOnlyBrokenLinks && d.linksTotal > d.links.length
      ? `<div class="li" style="color:var(--ink-3);justify-content:center">${esc(tr.lnk_showing.replace("{shown}", String(d.links.length)).replace("{total}", String(d.linksTotal)))}</div>`
      : "";
  ll.innerHTML = rows ? rows + note : `<div class="li" style="color:var(--ink-3)">${esc(tr.no_links)}</div>`;
}

function renderSerpPreview(d: ScoredPageData): void {
  const titleIn = $<HTMLInputElement>("serp-edit-title");
  const descIn = $<HTMLInputElement>("serp-edit-desc");
  const titleVal = titleIn ? titleIn.value : d.title;
  const descVal = descIn ? descIn.value : d.desc;

  const tCnt = $("serp-title-cnt");
  const dCnt = $("serp-desc-cnt");
  if (tCnt) {
    tCnt.textContent = `${titleVal.length} / 65`;
    tCnt.style.color = titleVal.length >= 30 && titleVal.length <= 65 ? "var(--ok)" : "var(--warn)";
  }
  if (dCnt) {
    dCnt.textContent = `${descVal.length} / 165`;
    dCnt.style.color = descVal.length >= 80 && descVal.length <= 165 ? "var(--ok)" : "var(--warn)";
  }

  let host = "";
  let breadcrumb = d.pageUrl;
  try {
    const u = new URL(d.pageUrl);
    host = u.hostname;
    const segs = u.pathname.split("/").filter(Boolean);
    breadcrumb = segs.length ? `${u.origin} › ${segs.join(" › ")}` : u.origin;
  } catch {
    // ignore
  }

  const maxTitle = serpMode === "mobile" ? 55 : 62;
  const maxDesc = serpMode === "mobile" ? 120 : 158;
  const clip = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s);

  const googleCard = $("serp-google-card");
  if (googleCard) {
    googleCard.classList.toggle("mobile", serpMode === "mobile");
    googleCard.innerHTML = `
      <div class="serp-site">
        <div class="serp-fav">${esc((host[0] || "W").toUpperCase())}</div>
        <div style="min-width:0">
          <div class="serp-site-name">${esc(host || "website")}</div>
          <div class="serp-cite">${esc(breadcrumb)}</div>
        </div>
      </div>
      <div class="serp-title">${esc(clip(titleVal || (currentLang === "en" ? "Untitled page" : "Página sin título"), maxTitle))}</div>
      <div class="serp-desc">${esc(clip(descVal || (currentLang === "en" ? "No meta description defined. Google will generate a snippet from page content." : "Sin meta description definida. Google generará un extracto automático del contenido."), maxDesc))}</div>
    `;
  }

  const socialCard = $("serp-social-card");
  if (socialCard) {
    const ogTitle = d.og_title || titleVal || host;
    const ogDesc = d.og_desc || descVal || "";
    let safeOgImage = "";
    if (d.og_image) {
      try {
        const resolved = new URL(d.og_image, d.pageUrl);
        if (resolved.protocol === "https:" || resolved.protocol === "http:") {
          safeOgImage = resolved.href;
        }
      } catch {
        // ignore invalid og:image URL
      }
    }
    socialCard.innerHTML = `
      <div class="social-img-wrap">
        ${safeOgImage ? `<img src="${esc(safeOgImage)}" alt="og:image" />` : `<span>${currentLang === "en" ? "No og:image (1200×630 recommended)" : "Sin og:image (recomendado 1200×630)"}</span>`}
      </div>
      <div class="social-body">
        <div class="social-host">${esc(host)}</div>
        <div class="social-title">${esc(clip(ogTitle, 75))}</div>
        ${ogDesc ? `<div class="social-desc">${esc(clip(ogDesc, 115))}</div>` : ""}
      </div>
    `;
  }
}

function renderSecurityAndGeo(d: ScoredPageData): void {
  const tr = t();
  const isEn = currentLang === "en";
  const hero = $("sec-geo-hero");
  const filesGrid = $("tech-files-grid");
  const botsGrid = $("ai-bots-grid");
  const headersList = $("sec-headers-list");

  const sh = d.securityHeaders;
  const grade = sh?.grade || (d.security.isHttps ? "C" : "F");
  const secScore = sh?.score ?? 0;
  const gradeBg =
    grade.startsWith("A")
      ? "background:var(--ok-soft);color:var(--ok)"
      : grade === "B" || grade === "C"
        ? "background:var(--warn-soft);color:var(--warn)"
        : "background:var(--err-soft);color:var(--err)";

  const geoScore = geoData?.geoScore;
  const geoBg =
    geoScore === undefined
      ? "background:var(--surface-2);color:var(--ink-2)"
      : geoScore >= 75
        ? "background:var(--ok-soft);color:var(--ok)"
        : geoScore >= 50
          ? "background:var(--warn-soft);color:var(--warn)"
          : "background:var(--err-soft);color:var(--err)";

  if (hero) {
    hero.innerHTML =
      `<div class="grade-card">
        <div class="grade-pill" style="${gradeBg}">${esc(grade)}</div>
        <div>
          <div class="grade-title">${isEn ? "HTTP Security Grade" : "Seguridad HTTP"} (${secScore}/100)</div>
          <div class="grade-sub">${sh?.mixedContentCount ? `${sh.mixedContentCount} ${isEn ? "mixed content items" : "recursos mixtos HTTP"}` : isEn ? "No mixed content detected" : "Sin contenido mixto HTTP"}</div>
        </div>
      </div>` +
      `<div class="grade-card">
        <div class="grade-pill num" style="${geoBg}">${geoScore !== undefined ? geoScore : "…"}</div>
        <div>
          <div class="grade-title">${isEn ? "GEO / AI Readiness" : "Preparación IA (GEO)"}</div>
          <div class="grade-sub">${geoScore !== undefined ? (isEn ? "AI crawlers, llms.txt & Schema" : "Bots IA, llms.txt y Schema") : isEn ? "Checking technical files…" : "Analizando archivos técnicos…"}</div>
        </div>
      </div>`;
  }

  if (filesGrid) {
    if (!geoData) {
      filesGrid.innerHTML = `<div class="file-card" style="grid-column:1/-1;color:var(--ink-3);font-size:11.5px">${isEn ? "Checking /robots.txt, /sitemap.xml, /llms.txt, /ads.txt..." : "Verificando /robots.txt, /sitemap.xml, /llms.txt y /ads.txt..."}</div>`;
    } else {
      const files = [
        { name: "/robots.txt", item: geoData.robotsTxt, optional: false },
        { name: "/sitemap.xml", item: geoData.sitemapXml, optional: false },
        { name: "/llms.txt", item: geoData.llmsTxt, optional: true },
        { name: "/ads.txt", item: geoData.adsTxt, optional: true },
      ];
      filesGrid.innerHTML = files
        .map((f) => {
          const cls = f.item.exists ? "b-ok" : f.optional ? "b-neutral" : "b-warn";
          const txt = f.item.exists ? tr.ok : f.optional ? (isEn ? "Absent" : "No existe") : tr.missing;
          return `<div class="file-card">
            <div class="file-name">${f.name}</div>
            <span class="badge ${cls}" style="align-self:flex-start">${esc(txt)}</span>
          </div>`;
        })
        .join("");
    }
  }

  if (botsGrid) {
    if (!geoData) {
      botsGrid.innerHTML = "";
    } else {
      botsGrid.innerHTML = geoData.aiBots
        .map(
          (b) => `<div class="bot-card">
            <div>
              <div class="bot-name">${esc(b.bot)}</div>
              <div class="bot-vendor">${esc(b.vendor)}</div>
            </div>
            <span class="badge ${b.allowed ? "b-ok" : "b-err"}">${esc(b.allowed ? (isEn ? "Allowed" : "Permitido") : isEn ? "Blocked" : "Bloqueado")}</span>
          </div>`
        )
        .join("");
    }
  }

  if (headersList) {
    const hdr = sh?.headers || {};
    const defs: Array<{ key: string; label: string; hintEs: string; hintEn: string }> = [
      { key: "strict-transport-security", label: "Strict-Transport-Security (HSTS)", hintEs: "Fuerza conexiones HTTPS en el navegador.", hintEn: "Enforces HTTPS connections in browsers." },
      { key: "content-security-policy", label: "Content-Security-Policy (CSP)", hintEs: "Protege contra XSS e inyección de scripts.", hintEn: "Mitigates XSS and script injection attacks." },
      { key: "x-frame-options", label: "X-Frame-Options", hintEs: "Previene ataques de clickjacking en iframes.", hintEn: "Prevents clickjacking via iframe embedding." },
      { key: "x-content-type-options", label: "X-Content-Type-Options", hintEs: "Evita MIME-sniffing (ideal: nosniff).", hintEn: "Prevents MIME-type sniffing (ideal: nosniff)." },
      { key: "referrer-policy", label: "Referrer-Policy", hintEs: "Controla qué URL de origen se comparte al navegar.", hintEn: "Controls referrer information sent on navigation." },
      { key: "permissions-policy", label: "Permissions-Policy", hintEs: "Restringe acceso a cámara, micrófono y geolocalización.", hintEn: "Restricts browser APIs like camera, mic and geolocation." },
    ];
    headersList.innerHTML = defs
      .map((def) => {
        const val = hdr[def.key];
        return `<div class="sr">
          <div style="flex:1;min-width:0">
            <div class="sr-key">${esc(def.label)}</div>
            <div class="sr-val" style="font-family:var(--font-mono);font-size:11px">${esc(val ? (val.length > 90 ? val.slice(0, 88) + "…" : val) : tr.not_found)}</div>
            <div class="sr-hint">${esc(isEn ? def.hintEn : def.hintEs)}</div>
          </div>
          <span class="badge ${val ? "b-ok" : "b-warn"}">${esc(val ? tr.ok : tr.missing)}</span>
        </div>`;
      })
      .join("");
  }
}

async function ensureGeoLoaded(d: ScoredPageData, force = false): Promise<void> {
  if (!force && geoLoadedForUrl === d.pageUrl && geoData) return;
  let origin = "";
  try {
    origin = new URL(d.pageUrl).origin;
  } catch {
    return;
  }
  geoLoadedForUrl = d.pageUrl;
  geoData = null;
  renderSecurityAndGeo(d);
  const res = await inspectTechFilesAndGeo(origin, d.schemaTypes, d.wordCount);
  if (scoredData?.pageUrl !== d.pageUrl) return;
  geoData = res;
  renderSecurityAndGeo(scoredData);
}

function showErr(msg: string): void {
  const l = $("loading");
  const e = $("err-box");
  if (l) l.style.display = "none";
  if (e) {
    e.textContent = msg;
    e.style.display = "block";
  }
}

function showResult(data: PageData): void {
  rawPageData = data;
  scoredData = scorePage(data);
  render(scoredData);
  const l = $("loading");
  const m = $("main");
  const e = $("err-box");
  if (l) l.style.display = "none";
  if (e) e.style.display = "none";
  if (m) m.style.display = "block";
}

function requestFreshAnalysis(tabId: number, url: string, forceRefresh = false): void {
  const l = $("loading");
  const m = $("main");
  if (l) l.style.display = "block";
  if (m) m.style.display = "none";

  chrome.runtime.sendMessage({ action: "analyzeTab", tabId, url, forceRefresh }, (res) => {
    if (chrome.runtime.lastError || !res?.success || !res.data) {
      showErr(t().err_page);
      return;
    }
    showResult(res.data as PageData);
  });
}

function copySummary(): void {
  if (!scoredData) return;
  const d = scoredData;
  const tr = t();
  const techs = Object.values(d.technologies)
    .flat()
    .map((x) => x.name + (x.version ? ` v${x.version}` : ""));
  const lines = [
    `# WebAnalyzer Pro v4.0 — ${d.pageUrl}`,
    `- **${tr.s_lbl}**: ${d.score}/100 (${platformLabel(d.platform, currentLang)})`,
    `- **Title** (${d.title.length}): ${d.title || tr.not_found}`,
    `- **Meta Description** (${d.desc.length}): ${d.desc || tr.not_found}`,
    `- **H1** (${d.h1s[0]?.length || 0}): ${d.h1s[0] || tr.not_found}`,
    `- **Canonical**: ${d.canonical || tr.not_found}`,
    `- **Schema**: ${d.schemaTypes.join(", ") || tr.not_found}`,
    `- **${tr.tab_tech}**: ${techs.join(", ") || tr.not_found}`,
  ];
  if (d.hosting) {
    lines.push(
      `- **Hosting**: ${d.hosting.hostingProvider || "—"} (${[d.hosting.ip, d.hosting.asn, d.hosting.location].filter(Boolean).join(" · ") || "—"})`,
      `- **Registrar**: ${d.hosting.registrar || "—"}${d.hosting.expiresDate ? ` (Exp: ${d.hosting.expiresDate})` : ""}`
    );
  }
  if (d.securityHeaders) {
    lines.push(
      `- **HTTP Security**: ${d.securityHeaders.grade} (${d.securityHeaders.score}/100) — ${Object.keys(d.securityHeaders.headers).join(", ") || "none"}`
    );
  }
  if (geoData) {
    lines.push(
      `- **GEO / AI Readiness**: ${geoData.geoScore}/100 | robots.txt: ${geoData.robotsTxt.exists ? "OK" : "NO"} | sitemap.xml: ${geoData.sitemapXml.exists ? "OK" : "NO"} | llms.txt: ${geoData.llmsTxt.exists ? "OK" : "NO"}`
    );
  }
  if (d.a11y) {
    lines.push(`- **Accessibility (a11y)**: ${d.a11y.score}/100`);
  }
  lines.push(
    "",
    `## ${tr.sec_alertas}`,
    ...d.alerts.map((a) => `- **[${a.t.toUpperCase()}]** ${a.m}`)
  );

  navigator.clipboard.writeText(lines.join("\n")).then(() => {
    const txt = $("btn-copy-txt");
    if (txt) {
      const orig = txt.textContent;
      txt.textContent = tr.copied;
      setTimeout(() => {
        if (txt) txt.textContent = orig;
      }, 1800);
    }
  });
}

function downloadPageJson(): void {
  if (!scoredData) return;
  let host = "page";
  try {
    host = new URL(scoredData.pageUrl).hostname;
  } catch {
    // ignore
  }
  const payload = {
    generatedAt: new Date().toISOString(),
    tool: "WebAnalyzer Pro v4.0",
    ...scoredData,
    geo: geoData,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `webanalyzer-page-${host}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function updateBatchDownloadLabel(): void {
  const n = selectedImageIndices.size;
  const btn = $<HTMLButtonElement>("btn-dl-selected");
  const txt = $("txt-dl-sel");
  if (btn) btn.disabled = n === 0;
  if (txt) {
    txt.textContent = t().btn_dl_selected.replace("{n}", String(n));
  }
}

function initIcons(): void {
  const set = (id: string, svg: string) => {
    const el = $(id);
    if (el) el.innerHTML = svg;
  };
  set("btn-refresh", icons.refresh(13));
  set("cta-ico", icons.globe(16));
  set("cta-arrow", icons.arrowRight(15));
  set("btn-pdf-ico", icons.download(14));
  set("btn-copy-ico", icons.copy(14));
  set("btn-json-ico", icons.code(14));
  set("pdf-ok-ico", icons.check(14));
  set("tech-ctx-ico", icons.cpu(14));
  set("ico-cap-vis", icons.camera(14));
  set("ico-cap-full", icons.image(14));
  set("ico-dl-sel", icons.download(13));
}

document.addEventListener("DOMContentLoaded", () => {
  initIcons();
  applyTheme(currentTheme);
  applyLang();

  $("btn-dark")?.addEventListener("click", () => {
    const next: Theme = currentTheme === "dark" ? "light" : "dark";
    saveTheme(next);
    applyTheme(next);
  });

  $("btn-lang")?.addEventListener("click", () => {
    currentLang = currentLang === "es" ? "en" : "es";
    saveLang(currentLang);
    applyLang();
    if (rawPageData) {
      scoredData = scorePage(rawPageData);
      render(scoredData);
    }
  });

  $("btn-refresh")?.addEventListener("click", () => {
    if (currentTabId !== null && currentTabUrl) {
      linkCheckResults.clear();
      showOnlyBrokenLinks = false;
      geoData = null;
      geoLoadedForUrl = "";
      requestFreshAnalysis(currentTabId, currentTabUrl, true);
    }
  });

  // Live SERP preview listeners
  $("serp-edit-title")?.addEventListener("input", () => {
    if (scoredData) renderSerpPreview(scoredData);
  });
  $("serp-edit-desc")?.addEventListener("input", () => {
    if (scoredData) renderSerpPreview(scoredData);
  });
  $("btn-serp-desktop")?.addEventListener("click", () => {
    serpMode = "desktop";
    if (scoredData) renderSerpPreview(scoredData);
  });
  $("btn-serp-mobile")?.addEventListener("click", () => {
    serpMode = "mobile";
    if (scoredData) renderSerpPreview(scoredData);
  });

  // Broken Link Checker listeners
  $("btn-check-links")?.addEventListener("click", async () => {
    if (!scoredData) return;
    const urls = scoredData.links.map((l) => l.fullUrl).filter((u): u is string => Boolean(u));
    if (!urls.length) return;
    const btn = $<HTMLButtonElement>("btn-check-links");
    const statusEl = $("links-check-status");
    const fltBtn = $("btn-filter-broken");
    if (btn) btn.disabled = true;
    linkCheckResults.clear();
    showOnlyBrokenLinks = false;

    const results = await checkLinksBatch(urls, (done, total) => {
      if (btn) {
        btn.textContent = t().btn_checking_links
          .replace("{done}", String(done))
          .replace("{total}", String(total));
      }
    });
    linkCheckResults = results;
    const allVals = [...results.values()];
    const brokenCount = allVals.filter((r) => !r.ok).length;
    const protectedCount = allVals.filter((r) => r.protected).length;
    const okCount = allVals.length - brokenCount - protectedCount;
    if (btn) {
      btn.disabled = false;
      btn.textContent = t().btn_check_links;
    }
    if (statusEl) {
      const baseTxt = t().links_check_done
        .replace("{ok}", String(okCount))
        .replace("{broken}", String(brokenCount));
      const protTxt =
        protectedCount > 0
          ? ` · ${protectedCount} ${currentLang === "en" ? "anti-bot" : "anti-bot"}`
          : "";
      statusEl.textContent = baseTxt + protTxt;
    }
    if (fltBtn) {
      fltBtn.style.display = brokenCount > 0 ? "inline-flex" : "none";
      fltBtn.textContent = t().btn_only_broken.replace("{n}", String(brokenCount));
    }
    if (scoredData) renderLinksList(scoredData);
  });

  $("btn-filter-broken")?.addEventListener("click", () => {
    showOnlyBrokenLinks = !showOnlyBrokenLinks;
    const fltBtn = $("btn-filter-broken");
    const brokenCount = [...linkCheckResults.values()].filter((r) => !r.ok).length;
    if (fltBtn) {
      fltBtn.textContent = showOnlyBrokenLinks
        ? t().btn_show_all_links
        : t().btn_only_broken.replace("{n}", String(brokenCount));
    }
    if (scoredData) renderLinksList(scoredData);
  });

  $("btn-pdf")?.addEventListener("click", () => {
    if (!scoredData) return;
    downloadPageReportPdf(scoredData, currentLang);
    const ok = $("pdf-ok");
    if (ok) {
      ok.style.display = "flex";
      setTimeout(() => {
        ok.style.display = "none";
      }, 3000);
    }
  });

  $("btn-copy")?.addEventListener("click", copySummary);
  $("btn-json")?.addEventListener("click", downloadPageJson);

  $("btn-copy-css")?.addEventListener("click", () => {
    const colors = scoredData?.design?.colors || [];
    if (!colors.length) return;
    const css = `:root {\n${colors.map((c, i) => `  --color-${i + 1}: ${c.hex};`).join("\n")}\n}`;
    navigator.clipboard.writeText(css).then(() => {
      const btn = $("btn-copy-css");
      if (btn) {
        const orig = btn.textContent;
        btn.textContent = t().copied;
        setTimeout(() => {
          btn.textContent = orig;
        }, 1500);
      }
    });
  });

  const setCapStatus = (msg: string, isErr = false) => {
    const el = $("cap-status");
    if (!el) return;
    el.textContent = msg;
    el.style.color = isErr ? "var(--err)" : "var(--accent)";
    el.style.display = msg ? "block" : "none";
  };

  $("btn-cap-visible")?.addEventListener("click", async () => {
    const fmt = ($<HTMLSelectElement>("cap-format")?.value || "png") as ScreenshotFormat;
    let host = "page";
    try {
      host = new URL(currentTabUrl).hostname;
    } catch {
      // ignore
    }
    setCapStatus(t().cap_capturing);
    try {
      await captureViewportScreenshot(fmt, host);
      setCapStatus(t().cap_done);
      setTimeout(() => setCapStatus(""), 2500);
    } catch {
      setCapStatus(t().cap_err, true);
    }
  });

  $("btn-cap-full")?.addEventListener("click", () => {
    if (currentTabId === null) return;
    const fmt = ($<HTMLSelectElement>("cap-format")?.value || "png") as ScreenshotFormat;
    let host = "page";
    try {
      host = new URL(currentTabUrl).hostname;
    } catch {
      // ignore
    }
    chrome.runtime.sendMessage(
      { action: "startFullPageCapture", tabId: currentTabId, format: fmt, hostname: host },
      () => {
        window.close();
      }
    );
  });

  const syncAllImageSelection = (selectAll: boolean) => {
    const imgs = scoredData?.mediaImages || [];
    const imgGrid = $("img-grid");
    selectedImageIndices.clear();
    if (selectAll) {
      imgs.forEach((_, idx) => selectedImageIndices.add(idx));
    }
    if (imgGrid) {
      imgGrid.querySelectorAll<HTMLElement>(".img-card").forEach((card) => {
        card.classList.toggle("selected", selectAll);
      });
      imgGrid.querySelectorAll<HTMLInputElement>(".img-check").forEach((chk) => {
        chk.checked = selectAll;
      });
    }
    updateBatchDownloadLabel();
  };

  $("btn-sel-all")?.addEventListener("click", () => syncAllImageSelection(true));
  $("btn-sel-none")?.addEventListener("click", () => syncAllImageSelection(false));

  $("btn-dl-selected")?.addEventListener("click", async () => {
    const imgs = scoredData?.mediaImages || [];
    const srcs = [...selectedImageIndices]
      .sort((a, b) => a - b)
      .map((i) => imgs[i]?.src)
      .filter((s): s is string => Boolean(s));
    if (!srcs.length) return;

    const fmt = ($<HTMLSelectElement>("img-format")?.value || "original") as ImageExportFormat;
    const btn = $<HTMLButtonElement>("btn-dl-selected");
    const txt = $("txt-dl-sel");
    if (btn) btn.disabled = true;
    await downloadSelectedImages(srcs, fmt, (done, total) => {
      if (txt) {
        txt.textContent = t().btn_dl_saving
          .replace("{done}", String(done))
          .replace("{total}", String(total));
      }
    });
    updateBatchDownloadLabel();
  });

  $("btn-site-audit")?.addEventListener("click", () => {
    if (!currentTabUrl) return;
    const url = chrome.runtime.getURL("results.html") + "?url=" + encodeURIComponent(currentTabUrl);
    chrome.tabs.create({ url });
    window.close();
  });

  document.querySelectorAll<HTMLButtonElement>(".tab[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.tab!;
      document.querySelectorAll(".tab").forEach((b) => b.classList.remove("on"));
      document.querySelectorAll(".panel").forEach((p) => p.classList.remove("on"));
      btn.classList.add("on");
      $(`p-${id}`)?.classList.add("on");
      if (id === "seguridad" && scoredData) {
        void ensureGeoLoaded(scoredData);
      }
    });
  });

  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs[0];
    if (!tab?.id || !tab.url) {
      showErr(t().err_tab);
      return;
    }
    let u: URL;
    try {
      u = new URL(tab.url);
    } catch {
      showErr(t().err_url);
      return;
    }
    if (["chrome:", "chrome-extension:", "about:", "edge:", "file:"].includes(u.protocol)) {
      showErr(t().err_sys);
      return;
    }

    currentTabId = tab.id;
    currentTabUrl = tab.url;
    const lt = $("loading-txt");
    if (lt) lt.textContent = t().loading.replace("{host}", u.hostname);

    const cacheKey = `wa_result_${tab.id}`;
    chrome.storage.session.get(cacheKey, (stored) => {
      const cached = stored[cacheKey] as { url?: string; data?: PageData; ts?: number } | undefined;
      if (cached && cached.url === tab.url && cached.data && cached.ts && Date.now() - cached.ts < 30000) {
        showResult(cached.data);
        if (!cached.data.hosting) {
          void lookupHostingAndDomain(u.hostname).then((hosting) => {
            if (!rawPageData || rawPageData.pageUrl !== tab.url) return;
            rawPageData.hosting = hosting;
            if (scoredData) {
              scoredData.hosting = hosting;
              render(scoredData);
            }
          });
        }
      } else {
        requestFreshAnalysis(tab.id!, tab.url!);
      }
    });
  });
});
