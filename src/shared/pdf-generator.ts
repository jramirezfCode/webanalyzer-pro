import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type {
  HostingInfo,
  Lang,
  ScoredPageData,
  SecurityHeadersData,
  SiteAggregate,
  SitePageResult,
  TechCategories,
} from "./types";
import type { TechFilesAndGeoResult } from "./security-geo";
import { I18N, TECH_SECTIONS, getTechDesc } from "./i18n";
import { PRI_ORDER, REC_PRIORITY, platformLabel } from "./scoring";
import { getSolutionSteps } from "./solutions";

type RGB = [number, number, number];

const C = {
  ink: [17, 17, 19] as RGB,
  ink2: [58, 58, 60] as RGB,
  muted: [104, 104, 110] as RGB,
  border: [220, 220, 226] as RGB,
  surface: [246, 246, 249] as RGB,
  white: [255, 255, 255] as RGB,
  accent: [0, 102, 204] as RGB,
  ok: [18, 112, 63] as RGB,
  okBg: [231, 246, 238] as RGB,
  warn: [146, 76, 0] as RGB,
  warnBg: [254, 243, 224] as RGB,
  err: [185, 28, 28] as RGB,
  errBg: [253, 232, 232] as RGB,
};

function dateStamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

function scoreColor(score: number): RGB {
  if (score >= 80) return C.ok;
  if (score >= 50) return C.warn;
  return C.err;
}

function getLastY(doc: jsPDF): number {
  return (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 40;
}

/**
 * Draws a crisp vector circular score gauge on the PDF.
 */
function drawScoreGauge(doc: jsPDF, cx: number, cy: number, r: number, score: number): void {
  const col = scoreColor(score);
  // Background ring
  doc.setDrawColor(225, 225, 230);
  doc.setLineWidth(2.6);
  doc.circle(cx, cy, r, "S");

  // Progress arc drawn with small smooth vector segments
  const pct = Math.max(0, Math.min(100, score)) / 100;
  const steps = Math.max(2, Math.round(pct * 60));
  if (pct > 0) {
    doc.setDrawColor(...col);
    doc.setLineWidth(2.6);
    const startAngle = -Math.PI / 2;
    const totalAngle = pct * Math.PI * 2;
    for (let i = 0; i < steps; i++) {
      const a1 = startAngle + (i / steps) * totalAngle;
      const a2 = startAngle + ((i + 1) / steps) * totalAngle;
      doc.line(
        cx + Math.cos(a1) * r,
        cy + Math.sin(a1) * r,
        cx + Math.cos(a2) * r,
        cy + Math.sin(a2) * r
      );
    }
  }

  // Centered score number
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(...col);
  doc.text(String(score), cx, cy + 1.5, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);
  doc.setTextColor(...C.muted);
  doc.text("/ 100", cx, cy + 5.8, { align: "center" });
}

function drawRunningChrome(doc: jsPDF, title: string, domain: string, dateText: string): void {
  const total = doc.getNumberOfPages();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    // Subtle top running header on pages 2..N
    if (i > 1) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(...C.ink);
      doc.text(`WebAnalyzer Pro · ${title}`, 14, 10);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...C.muted);
      doc.text(domain, pageW - 14, 10, { align: "right" });
      doc.setDrawColor(...C.border);
      doc.setLineWidth(0.3);
      doc.line(14, 12.5, pageW - 14, 12.5);
    }
    // Footer on all pages
    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.3);
    doc.line(14, pageH - 12, pageW - 14, pageH - 12);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...C.muted);
    doc.text(`WebAnalyzer Pro v4.0 · ${domain} · ${dateText}`, 14, pageH - 7.5);
    doc.text(`${i} / ${total}`, pageW - 14, pageH - 7.5, { align: "right" });
  }
}

function drawSectionTitle(doc: jsPDF, title: string, y: number): number {
  const pageH = doc.internal.pageSize.getHeight();
  if (y > pageH - 36) {
    doc.addPage();
    y = 20;
  }
  doc.setFillColor(...C.ink);
  doc.rect(14, y - 3.3, 2.2, 4.4, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...C.ink);
  doc.text(title.toUpperCase(), 18.5, y);
  return y + 5;
}

function drawHostingBox(doc: jsPDF, hosting: HostingInfo | undefined, y: number, lang: Lang): number {
  if (!hosting) return y;
  const pageW = doc.internal.pageSize.getWidth();
  const boxW = pageW - 28;
  const isEn = lang === "en";

  doc.setFillColor(...C.surface);
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.35);
  doc.roundedRect(14, y, boxW, 22, 2.5, 2.5, "FD");

  const cols = [
    {
      lbl: isEn ? "HOSTING PROVIDER" : "PROVEEDOR DE HOSTING",
      val: hosting.hostingProvider || "—",
      sub: [hosting.ip, hosting.asn].filter(Boolean).join(" · ") || "—",
    },
    {
      lbl: isEn ? "SERVER LOCATION" : "UBICACIÓN SERVIDOR",
      val: hosting.location || "—",
      sub: hosting.rootDomain,
    },
    {
      lbl: isEn ? "DOMAIN REGISTRAR" : "PROVEEDOR DE DOMINIO",
      val: hosting.registrar || "—",
      sub: hosting.expiresDate ? `${isEn ? "Exp" : "Expira"}: ${hosting.expiresDate}` : "—",
    },
    {
      lbl: "NAMESERVERS",
      val: hosting.nameservers[0] || "—",
      sub: hosting.nameservers[1] || "—",
    },
  ];

  const colW = boxW / 4;
  cols.forEach((col, i) => {
    const x = 18 + i * colW;
    if (i > 0) {
      doc.setDrawColor(...C.border);
      doc.line(14 + i * colW, y + 4, 14 + i * colW, y + 18);
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.5);
    doc.setTextColor(...C.muted);
    doc.text(col.lbl, x, y + 6.5);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...C.ink);
    const valClip = col.val.length > 26 ? col.val.slice(0, 24) + "…" : col.val;
    doc.text(valClip, x, y + 12.2);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...C.ink2);
    const subClip = col.sub.length > 30 ? col.sub.slice(0, 28) + "…" : col.sub;
    doc.text(subClip, x, y + 17.5);
  });

  return y + 28;
}

function drawTechPills(doc: jsPDF, techs: TechCategories | null, y: number): number {
  if (!techs) return y;
  const pageW = doc.internal.pageSize.getWidth();
  const names = Object.values(techs)
    .flat()
    .map((x) => x.name + (x.version ? ` v${x.version}` : ""));
  if (!names.length) return y;

  let x = 14;
  let curY = y;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);

  for (const label of names) {
    const w = doc.getTextWidth(label) + 7;
    if (x + w > pageW - 14) {
      x = 14;
      curY += 7.5;
    }
    doc.setFillColor(...C.surface);
    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, curY - 4.2, w, 6, 3, 3, "FD");
    doc.setTextColor(...C.ink);
    doc.text(label, x + 3.5, curY - 0.3);
    x += w + 2.5;
  }

  return curY + 8;
}

/**
 * Executive Page Audit PDF (Portrait A4)
 */
export function downloadPageReportPdf(data: ScoredPageData, lang: Lang): void {
  const tr = I18N[lang];
  const isEn = lang === "en";
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();

  let hostname = "website";
  try {
    hostname = new URL(data.pageUrl).hostname;
  } catch {
    // ignore
  }
  const dateText = new Date().toLocaleDateString(isEn ? "en-US" : "es-PE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  // Top Header Card with Score Gauge
  doc.setFillColor(...C.ink);
  doc.roundedRect(14, 13, pageW - 28, 28, 3, 3, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(...C.white);
  doc.text("WebAnalyzer Pro", 20, 23);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(210, 210, 218);
  doc.text(`${hostname}  ·  ${platformLabel(data.platform, lang)}`, 20, 30.5);
  doc.setFontSize(8);
  doc.text(`${isEn ? "Page SEO & Technical Report" : "Reporte SEO y Técnico"} · ${dateText}`, 20, 36.5);

  // Score Box on right of hero
  let y = 48;
  doc.setFillColor(...C.surface);
  doc.setDrawColor(...C.border);
  doc.roundedRect(14, y, pageW - 28, 30, 3, 3, "FD");
  drawScoreGauge(doc, 32, y + 15, 11, data.score);

  const grade =
    data.score >= 80 ? tr.s_excellent : data.score >= 60 ? tr.s_good : data.score >= 40 ? tr.s_improve : tr.s_urgent;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...C.ink);
  doc.text(grade, 50, y + 11.5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...C.muted);
  doc.text(data.pageUrl.length > 78 ? data.pageUrl.slice(0, 75) + "…" : data.pageUrl, 50, y + 17);

  const allTechCount = Object.values(data.technologies).reduce((a, b) => a + b.length, 0);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...C.ink2);
  doc.text(
    `${tr.stat_tech}: ${allTechCount}   ·   ${tr.stat_links}: ${data.linksTotal}   ·   ${tr.stat_schema}: ${data.schemaTypes.length}   ·   ${tr.cont_words}: ${data.wordCount}`,
    50,
    y + 24
  );

  y += 37;

  // Hosting & Domain Box
  if (data.hosting) {
    y = drawSectionTitle(doc, isEn ? "Hosting & Domain Infrastructure" : "Infraestructura: Hosting y Dominio", y);
    y = drawHostingBox(doc, data.hosting, y, lang);
  }

  // Alerts Table
  y = drawSectionTitle(doc, tr.sec_alertas, y);
  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14, top: 18, bottom: 18 },
    theme: "grid",
    styles: { fontSize: 8.5, cellPadding: 2.8, textColor: C.ink2, lineColor: C.border, lineWidth: 0.2 },
    headStyles: { fillColor: C.ink, textColor: C.white, fontStyle: "bold" },
    head: [[isEn ? "Status" : "Estado", isEn ? "Audit Check" : "Verificación"]],
    body: data.alerts.map((a) => [
      a.t === "ok" ? "OK" : a.t === "warn" ? tr.warn.toUpperCase() : "ERROR",
      a.m,
    ]),
    columnStyles: { 0: { cellWidth: 26, halign: "center", fontStyle: "bold" } },
    didParseCell: (hook) => {
      if (hook.section === "body" && hook.column.index === 0) {
        const val = String(hook.cell.raw);
        if (val === "OK") {
          hook.cell.styles.textColor = C.ok;
          hook.cell.styles.fillColor = C.okBg;
        } else if (val === "ERROR") {
          hook.cell.styles.textColor = C.err;
          hook.cell.styles.fillColor = C.errBg;
        } else {
          hook.cell.styles.textColor = C.warn;
          hook.cell.styles.fillColor = C.warnBg;
        }
      }
    },
  });
  y = getLastY(doc) + 8;

  // Recommendations
  const active = [...(data.activeRecs || [])].sort(
    (a, b) => PRI_ORDER[REC_PRIORITY[a] || "low"] - PRI_ORDER[REC_PRIORITY[b] || "low"]
  );
  if (active.length > 0) {
    y = drawSectionTitle(doc, `${tr.sec_rec} (${platformLabel(data.platform, lang)})`, y);
    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14, top: 18, bottom: 18 },
      theme: "grid",
      styles: { fontSize: 8.2, cellPadding: 3, textColor: C.ink2, lineColor: C.border, lineWidth: 0.2 },
      headStyles: { fillColor: C.ink, textColor: C.white, fontStyle: "bold" },
      alternateRowStyles: { fillColor: C.surface },
      head: [[isEn ? "Priority" : "Prioridad", isEn ? "Action" : "Acción", isEn ? "How to fix" : "Pasos recomendados"]],
      body: active.map((key) => {
        const pri = REC_PRIORITY[key] || "low";
        const priLbl =
          pri === "critical" ? tr.pri_critical : pri === "high" ? tr.pri_high : pri === "medium" ? tr.pri_medium : tr.pri_low;
        const steps = getSolutionSteps(key, data.platform, lang)
          .map((s, i) => `${i + 1}. ${s}`)
          .join("\n");
        return [priLbl, tr.rec_titles[key] || key, steps];
      }),
      columnStyles: {
        0: { cellWidth: 23, halign: "center", fontStyle: "bold" },
        1: { cellWidth: 44, fontStyle: "bold", textColor: C.ink },
      },
    });
    y = getLastY(doc) + 8;
  }

  // SEO Meta Table
  y = drawSectionTitle(doc, "SEO · Open Graph · Twitter Card", y);
  const seoKeys: Array<[string, string]> = [
    ["Title", "title"],
    ["Meta Description", "desc"],
    ["H1", "h1"],
    ["Canonical", "canonical"],
    ["Robots", "robots"],
    ["og:title", "og_title"],
    ["og:description", "og_desc"],
    ["og:image", "og_image"],
    ["twitter:card", "tw_card"],
  ];
  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14, top: 18, bottom: 18 },
    theme: "grid",
    styles: { fontSize: 8.2, cellPadding: 2.6, textColor: C.ink2, lineColor: C.border, lineWidth: 0.2 },
    headStyles: { fillColor: C.ink, textColor: C.white, fontStyle: "bold" },
    alternateRowStyles: { fillColor: C.surface },
    head: [[isEn ? "Tag" : "Etiqueta", isEn ? "Value" : "Valor", isEn ? "Status" : "Estado"]],
    body: seoKeys.map(([label, key]) => {
      const f = data.seo[key];
      const ch = typeof f?.l === "number" && f.l > 0 ? ` (${f.l} ch)` : "";
      const st = f?.s === "ok" ? tr.ok : f?.s === "warn" ? tr.warn : tr.missing;
      return [label, `${f?.v || "—"}${ch}`, st];
    }),
    columnStyles: {
      0: { cellWidth: 34, fontStyle: "bold", textColor: C.ink },
      2: { cellWidth: 22, halign: "center", fontStyle: "bold" },
    },
  });
  y = getLastY(doc) + 8;

  // Tech Stack Table
  const techRows: string[][] = [];
  for (const sec of TECH_SECTIONS) {
    for (const item of data.technologies[sec.key] || []) {
      techRows.push([
        isEn ? sec.label_en : sec.label_es,
        item.name + (item.version ? ` v${item.version}` : ""),
        getTechDesc(item.name, lang) || "—",
      ]);
    }
  }
  if (techRows.length > 0) {
    y = drawSectionTitle(doc, `${tr.tab_tech} (${techRows.length})`, y);
    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14, top: 18, bottom: 18 },
      theme: "grid",
      styles: { fontSize: 8.2, cellPadding: 2.5, textColor: C.ink2, lineColor: C.border, lineWidth: 0.2 },
      headStyles: { fillColor: C.ink, textColor: C.white, fontStyle: "bold" },
      alternateRowStyles: { fillColor: C.surface },
      head: [[isEn ? "Category" : "Categoría", isEn ? "Technology" : "Tecnología", isEn ? "Description" : "Descripción"]],
      body: techRows,
      columnStyles: {
        0: { cellWidth: 42 },
        1: { cellWidth: 42, fontStyle: "bold", textColor: C.ink },
      },
    });
  }

  drawRunningChrome(doc, isEn ? "Page Audit" : "Auditoría de Página", hostname, dateText);
  doc.save(`webanalyzer-${hostname}-${dateStamp()}.pdf`);
}

/**
 * Executive Site Audit PDF (Landscape A4)
 * Structured Executive Page 1 (Gauge + KPIs + Hosting & Domain + Impact Bars + Tech Pills),
 * smart pagination (no orphan pages), and crisp multi-page URL detail table.
 */
function drawSecurityGeoBox(
  doc: jsPDF,
  securityHeaders: SecurityHeadersData | null | undefined,
  geo: TechFilesAndGeoResult | null | undefined,
  y: number,
  lang: Lang
): number {
  if (!securityHeaders && !geo) return y;
  const pageW = doc.internal.pageSize.getWidth();
  const boxW = pageW - 28;
  const isEn = lang === "en";

  doc.setFillColor(...C.surface);
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.35);
  doc.roundedRect(14, y, boxW, 22, 2.5, 2.5, "FD");

  const hdrCount = securityHeaders ? Object.keys(securityHeaders.headers).length : 0;
  const allowedBots = geo ? geo.aiBots.filter((b) => b.allowed).length : 0;
  const totalBots = geo ? geo.aiBots.length : 0;

  const cols = [
    {
      lbl: isEn ? "HTTP SECURITY" : "SEGURIDAD HTTP",
      val: securityHeaders ? `${securityHeaders.grade} (${securityHeaders.score}/100)` : "—",
      sub: securityHeaders ? `${hdrCount}/6 ${isEn ? "headers active" : "cabeceras activas"}` : "—",
    },
    {
      lbl: isEn ? "GEO / AI READINESS" : "PREPARACIÓN IA (GEO)",
      val: geo ? `${geo.geoScore} / 100` : "—",
      sub: geo ? `${allowedBots}/${totalBots} ${isEn ? "AI bots allowed" : "bots IA permitidos"}` : "—",
    },
    {
      lbl: "ROBOTS / SITEMAP",
      val: geo
        ? `robots: ${geo.robotsTxt.exists ? "OK" : "NO"} · sitemap: ${geo.sitemapXml.exists ? "OK" : "NO"}`
        : "—",
      sub: geo ? `llms.txt: ${geo.llmsTxt.exists ? "OK" : "NO"} · ads.txt: ${geo.adsTxt.exists ? "OK" : "NO"}` : "—",
    },
    {
      lbl: isEn ? "AI CRAWLERS" : "BOTS DE IA",
      val: geo
        ? geo.aiBots
            .slice(0, 3)
            .map((b) => `${b.bot.replace("Bot", "")}:${b.allowed ? "OK" : "X"}`)
            .join(" ")
        : "—",
      sub: geo
        ? geo.aiBots
            .slice(3, 6)
            .map((b) => `${b.bot.replace("Bot", "")}:${b.allowed ? "OK" : "X"}`)
            .join(" ")
        : "—",
    },
  ];

  const colW = boxW / 4;
  cols.forEach((col, i) => {
    const x = 18 + i * colW;
    if (i > 0) {
      doc.setDrawColor(...C.border);
      doc.line(14 + i * colW, y + 4, 14 + i * colW, y + 18);
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.5);
    doc.setTextColor(...C.muted);
    doc.text(col.lbl, x, y + 6.5);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...C.ink);
    const valClip = col.val.length > 30 ? col.val.slice(0, 28) + "…" : col.val;
    doc.text(valClip, x, y + 12.2);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...C.ink2);
    const subClip = col.sub.length > 34 ? col.sub.slice(0, 32) + "…" : col.sub;
    doc.text(subClip, x, y + 17.5);
  });

  return y + 28;
}

export function downloadSiteAuditPdf(
  hostname: string,
  agg: SiteAggregate,
  results: SitePageResult[],
  techs: TechCategories | null,
  hosting: HostingInfo | null,
  lang: Lang,
  securityHeaders?: SecurityHeadersData | null,
  geo?: TechFilesAndGeoResult | null
): void {
  const tr = I18N[lang];
  const isEn = lang === "en";
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const dateText = new Date().toLocaleDateString(isEn ? "en-US" : "es-PE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  // ── PAGE 1: EXECUTIVE SUMMARY ───────────────────────────────
  doc.setFillColor(...C.ink);
  doc.roundedRect(14, 12, pageW - 28, 22, 3, 3, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(...C.white);
  doc.text("WebAnalyzer Pro · Site Audit", 20, 21.5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(210, 210, 218);
  doc.text(hostname, 20, 28.5);
  doc.setFontSize(8.5);
  doc.text(dateText, pageW - 20, 21.5, { align: "right" });
  doc.text(`${agg.total} ${isEn ? "pages audited" : "páginas auditadas"}`, pageW - 20, 28.5, { align: "right" });

  // Score Gauge + 4 KPI Cards Row
  let y = 40;
  const totalIssues = agg.issues.reduce((s, i) => s + i.count, 0);

  // Left Score Gauge Card
  doc.setFillColor(...C.surface);
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.35);
  doc.roundedRect(14, y, 64, 28, 3, 3, "FD");
  drawScoreGauge(doc, 30, y + 14, 10, agg.avgScore);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.setTextColor(...C.muted);
  doc.text(tr.sa_sum_score.toUpperCase(), 45, y + 10.5);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...scoreColor(agg.avgScore));
  doc.text(
    agg.avgScore >= 80 ? tr.s_excellent : agg.avgScore >= 60 ? tr.s_good : tr.s_urgent,
    45,
    y + 17.5
  );

  // 3 KPI Cards on right
  const kpis = [
    {
      label: tr.sa_sum_pages,
      val: String(agg.total),
      sub: `${agg.success} ok · ${agg.failed} err`,
      accent: C.ink,
    },
    {
      label: tr.sa_sum_issues,
      val: String(totalIssues),
      sub: `${agg.issues.length} ${isEn ? "issue types" : "tipos de problema"}`,
      accent: totalIssues > 0 ? C.warn : C.ok,
    },
    {
      label: tr.sa_sum_dups,
      val: String(agg.duplicates.length),
      sub: agg.duplicates.length ? "Title / Desc / H1" : tr.sa_sum_no_dups,
      accent: agg.duplicates.length > 0 ? C.warn : C.ok,
    },
  ];
  const kpiAreaW = pageW - 28 - 64 - 9;
  const kpiW = kpiAreaW / 3;
  kpis.forEach((k, idx) => {
    const x = 14 + 64 + 3 + idx * (kpiW + 3);
    doc.setFillColor(...C.surface);
    doc.setDrawColor(...C.border);
    doc.roundedRect(x, y, kpiW, 28, 3, 3, "FD");
    doc.setFillColor(...k.accent);
    doc.roundedRect(x + 4, y + 5, 10, 1.5, 0.7, 0.7, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.setTextColor(...k.accent);
    doc.text(k.val, x + 4, y + 15);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.2);
    doc.setTextColor(...C.ink);
    doc.text(k.label.toUpperCase(), x + 4, y + 20.5);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...C.muted);
    doc.text(k.sub, x + 4, y + 24.8);
  });

  y += 35;

  // Hosting & Domain Infrastructure
  if (hosting) {
    y = drawSectionTitle(doc, isEn ? "Hosting & Domain Infrastructure" : "Infraestructura: Hosting y Dominio", y);
    y = drawHostingBox(doc, hosting, y, lang);
  }

  // HTTP Security & GEO / AI Readiness
  if (securityHeaders || geo) {
    y = drawSectionTitle(
      doc,
      isEn ? "HTTP Security & AI Readiness (GEO)" : "Seguridad HTTP & Preparación IA (GEO)",
      y
    );
    y = drawSecurityGeoBox(doc, securityHeaders, geo, y, lang);
  }

  // Issues Breakdown with Visual Impact Bars (fits cleanly on Page 1)
  if (agg.issues.length > 0) {
    y = drawSectionTitle(doc, tr.sa_issues_hdr, y);
    const maxPages = Math.max(1, agg.success || agg.total);
    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14, top: 18, bottom: 18 },
      theme: "grid",
      styles: { fontSize: 8.2, cellPadding: 2.5, textColor: C.ink2, lineColor: C.border, lineWidth: 0.2 },
      headStyles: { fillColor: C.ink, textColor: C.white, fontStyle: "bold" },
      alternateRowStyles: { fillColor: C.surface },
      head: [
        [
          isEn ? "Severity" : "Severidad",
          isEn ? "Detected Issue" : "Problema detectado",
          isEn ? "Impact" : "Impacto",
          isEn ? "Pages" : "Páginas",
        ],
      ],
      body: agg.issues.map((i) => {
        const pct = Math.min(100, Math.round(((i.pageCount || i.count) / maxPages) * 100));
        return [
          i.sev === "err" ? "ERROR" : tr.warn.toUpperCase(),
          tr.sa_issues_labels[i.key] || i.key,
          `${pct}%`,
          String(i.pageCount || i.count),
        ];
      }),
      columnStyles: {
        0: { cellWidth: 26, halign: "center", fontStyle: "bold" },
        2: { cellWidth: 52, halign: "right" },
        3: { cellWidth: 24, halign: "right", fontStyle: "bold", textColor: C.ink },
      },
      didParseCell: (hook) => {
        if (hook.section === "body" && hook.column.index === 0) {
          const isErr = hook.cell.raw === "ERROR";
          hook.cell.styles.textColor = isErr ? C.err : C.warn;
          hook.cell.styles.fillColor = isErr ? C.errBg : C.warnBg;
        }
      },
      didDrawCell: (hook) => {
        if (hook.section === "body" && hook.column.index === 2) {
          const pct = parseInt(String(hook.cell.raw), 10) || 0;
          const barX = hook.cell.x + 3;
          const barY = hook.cell.y + hook.cell.height / 2 - 1.4;
          const barW = hook.cell.width - 17;
          doc.setFillColor(230, 230, 236);
          doc.roundedRect(barX, barY, barW, 2.8, 1.4, 1.4, "F");
          const sev = agg.issues[hook.row.index]?.sev;
          doc.setFillColor(...(sev === "err" ? C.err : C.warn));
          doc.roundedRect(barX, barY, Math.max(1.5, (barW * pct) / 100), 2.8, 1.4, 1.4, "F");
        }
      },
    });
    y = getLastY(doc) + 7;
  }

  // Tech Stack Pills (stays on Page 1 if room, otherwise flows cleanly)
  if (techs && Object.values(techs).flat().length > 0) {
    const pageH = doc.internal.pageSize.getHeight();
    if (y > pageH - 30) {
      doc.addPage();
      y = 20;
    }
    y = drawSectionTitle(doc, tr.sa_tech_hdr, y);
    y = drawTechPills(doc, techs, y + 2);
  }

  // Duplicates (flows naturally right below without creating an orphan page!)
  if (agg.duplicates.length > 0) {
    const pageH = doc.internal.pageSize.getHeight();
    if (y > pageH - 42) {
      doc.addPage();
      y = 20;
    }
    y = drawSectionTitle(doc, `${tr.sa_dups_hdr} (${agg.duplicates.length})`, y);
    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14, top: 18, bottom: 18 },
      theme: "grid",
      styles: { fontSize: 8, cellPadding: 2.4, textColor: C.ink2, lineColor: C.border, lineWidth: 0.2 },
      headStyles: { fillColor: C.ink, textColor: C.white, fontStyle: "bold" },
      alternateRowStyles: { fillColor: C.surface },
      head: [[isEn ? "Type" : "Tipo", isEn ? "Repeated Content" : "Contenido repetido", isEn ? "Count" : "Págs", "URLs"]],
      body: agg.duplicates.slice(0, 30).map((d) => [
        d.type,
        d.text.slice(0, 85),
        String(d.urls.length),
        d.urls
          .slice(0, 4)
          .map((u) => {
            try {
              return new URL(u).pathname || "/";
            } catch {
              return u;
            }
          })
          .join(", ") + (d.urls.length > 4 ? ` (+${d.urls.length - 4})` : ""),
      ]),
      columnStyles: {
        0: { cellWidth: 24, fontStyle: "bold", halign: "center" },
        2: { cellWidth: 16, halign: "center", fontStyle: "bold" },
      },
    });
  }

  // ── FULL PAGES DETAIL TABLE ─────────────────────────────────
  doc.addPage();
  const tableY = drawSectionTitle(
    doc,
    `${isEn ? "Audited Pages Detail" : "Detalle de páginas auditadas"} (${results.length})`,
    20
  );

  autoTable(doc, {
    startY: tableY,
    margin: { left: 14, right: 14, top: 18, bottom: 18 },
    theme: "grid",
    styles: {
      fontSize: 7.8,
      cellPadding: 2.5,
      textColor: C.ink2,
      lineColor: C.border,
      lineWidth: 0.2,
      overflow: "linebreak",
    },
    headStyles: { fillColor: C.ink, textColor: C.white, fontStyle: "bold", fontSize: 7.6 },
    alternateRowStyles: { fillColor: C.surface },
    head: [
      ["URL", "HTTP", "Score", "Title", "T.Len", "D.Len", "H1", "Canon", "Schema", "Index", "NoAlt"],
    ],
    body: results.map((r) => {
      let path = r.url;
      try {
        const u = new URL(r.url);
        path = (u.pathname || "/") + (u.search || "");
      } catch {
        // ignore
      }
      return [
        path.length > 48 ? path.slice(0, 45) + "…" : path,
        String(r.status || "ERR"),
        r.success ? String(r.score) : "—",
        r.title ? (r.title.length > 46 ? r.title.slice(0, 43) + "…" : r.title) : "—",
        r.success ? String(r.titleLen) : "—",
        r.success ? String(r.descLen) : "—",
        r.success ? String(r.h1Count) : "—",
        r.success ? (r.canonical ? "OK" : "—") : "—",
        r.success ? String(r.schemaCount) : "—",
        r.success ? (r.indexable ? "OK" : "NO") : "—",
        r.success ? String(r.imgSinAlt) : "—",
      ];
    }),
    columnStyles: {
      0: { cellWidth: 64, textColor: C.ink },
      1: { cellWidth: 15, halign: "center", fontStyle: "bold" },
      2: { cellWidth: 15, halign: "center", fontStyle: "bold" },
      3: { cellWidth: 66 },
      4: { cellWidth: 14, halign: "right" },
      5: { cellWidth: 14, halign: "right" },
      6: { cellWidth: 12, halign: "right" },
      7: { cellWidth: 16, halign: "center" },
      8: { cellWidth: 16, halign: "right" },
      9: { cellWidth: 15, halign: "center" },
      10: { cellWidth: 15, halign: "right" },
    },
    didParseCell: (hook) => {
      if (hook.section !== "body") return;
      if (hook.column.index === 1) {
        const st = Number(hook.cell.raw);
        if (st >= 200 && st < 300) {
          hook.cell.styles.textColor = C.ok;
          hook.cell.styles.fillColor = C.okBg;
        } else {
          hook.cell.styles.textColor = C.err;
          hook.cell.styles.fillColor = C.errBg;
        }
      } else if (hook.column.index === 2) {
        const n = Number(hook.cell.raw);
        if (!Number.isNaN(n)) {
          hook.cell.styles.textColor = scoreColor(n);
          hook.cell.styles.fillColor = n >= 80 ? C.okBg : n >= 50 ? C.warnBg : C.errBg;
        }
      }
    },
  });

  drawRunningChrome(doc, "Site Audit", hostname, dateText);
  doc.save(`webanalyzer-site-audit-${hostname}-${dateStamp()}.pdf`);
}
