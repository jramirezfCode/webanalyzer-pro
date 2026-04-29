// content.js — se ejecuta en la página activa y extrae toda la información
// Este script tiene acceso completo al DOM de la página, igual que Wappalyzer

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "analyze") {
    try {
      const data = extractPageData();
      sendResponse({ success: true, data });
    } catch (e) {
      sendResponse({ success: false, error: e.message });
    }
  }
  return true; // mantener canal abierto para respuesta async
});

function extractPageData() {
  const html = document.documentElement.innerHTML;
  const h = html.toLowerCase();

  // ── META HELPER ──────────────────────────────────────
  const getMeta = (name) => {
    const el = document.querySelector(`meta[name="${name}"]`) ||
                document.querySelector(`meta[property="${name}"]`);
    return el ? (el.getAttribute("content") || "") : "";
  };

  // ── SEO ──────────────────────────────────────────────
  const title = document.title?.trim() || "";
  const desc = getMeta("description");
  const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute("href") || "";
  const robots = getMeta("robots");
  const h1els = [...document.querySelectorAll("h1")].map(e => e.innerText?.trim()).filter(Boolean);
  const h2count = document.querySelectorAll("h2").length;
  const h3count = document.querySelectorAll("h3").length;
  const og_title = getMeta("og:title");
  const og_desc = getMeta("og:description");
  const og_image = getMeta("og:image");
  const og_url = getMeta("og:url");
  const tw_card = getMeta("twitter:card");
  const tw_title = getMeta("twitter:title");
  const tw_desc = getMeta("twitter:description");

  // ── SCHEMA ───────────────────────────────────────────
  const schemaScripts = [...document.querySelectorAll('script[type="application/ld+json"]')];
  const schemaData = schemaScripts.map(s => {
    try { return JSON.parse(s.textContent); } catch { return null; }
  }).filter(Boolean);
  const schemaTypes = [];
  schemaData.forEach(sd => {
    [sd].flat().forEach(item => {
      [item?.["@type"]].flat().filter(Boolean).forEach(t => {
        if (!schemaTypes.includes(t)) schemaTypes.push(t);
      });
    });
  });

  // ── IMÁGENES ─────────────────────────────────────────
  const imgs = [...document.querySelectorAll("img")];
  const imgTotal = imgs.length;
  const imgSinAlt = imgs.filter(i => !i.getAttribute("alt")).length;
  const imgWebp = imgs.filter(i => (i.getAttribute("src") || "").toLowerCase().includes(".webp")).length;
  const imgLazy = imgs.filter(i => i.getAttribute("loading") === "lazy").length;

  // ── CONTENIDO ────────────────────────────────────────
  const bodyText = document.body?.innerText || "";
  const wordCount = bodyText.trim().split(/\s+/).filter(w => w.length > 2).length;

  // ── LINKS ────────────────────────────────────────────
  const pageUrl = window.location.href;
  const base = new URL(pageUrl);
  const seen = new Set();
  const links = [];
  [...document.querySelectorAll("a[href]")].forEach(a => {
    const href = a.getAttribute("href") || "";
    if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("javascript:")) return;
    let full;
    try { full = new URL(href, pageUrl).href; } catch { return; }
    if (seen.has(full)) return;
    seen.add(full);
    const internal = full.startsWith(base.origin);
    links.push({ url: internal ? full.replace(base.origin, "") || "/" : full, type: internal ? "interno" : "externo" });
    if (links.length >= 60) return;
  });

  // ── SEGURIDAD ────────────────────────────────────────
  const isHttps = pageUrl.startsWith("https://");
  const hasCookiePolicy = h.includes("cookie") && (
    h.includes("gdpr") || h.includes("consent") || h.includes("cookieyes") ||
    h.includes("cookiebot") || h.includes("moove") || h.includes("privacidad")
  );
  const hasPrivacy = h.includes("privacy") || h.includes("privacidad") || h.includes("política de privacidad");
  const hasViewport = !!document.querySelector('meta[name="viewport"]');
  const hasFavicon = !!(document.querySelector('link[rel="icon"]') || document.querySelector('link[rel="shortcut icon"]'));

  // ── TECNOLOGÍAS ──────────────────────────────────────
  const technologies = detectTech(h, html, pageUrl);

  return {
    pageUrl,
    title, desc, canonical, robots,
    h1s: h1els, h2count, h3count,
    og_title, og_desc, og_image, og_url,
    tw_card, tw_title, tw_desc,
    schemaTypes, schemaData,
    images: { total: imgTotal, sinAlt: imgSinAlt, webp: imgWebp, lazy: imgLazy },
    wordCount,
    links,
    security: { isHttps, hasCookiePolicy, hasPrivacy, hasViewport, hasFavicon },
    technologies,
  };
}

function detectTech(h, rawHtml, pageUrl) {
  const stylesheets = [...document.querySelectorAll('link[rel="stylesheet"]')].map(l => l.getAttribute("href") || "");
  const scripts = [...document.querySelectorAll("script[src]")].map(s => s.getAttribute("src") || "");
  const allSrc = [...stylesheets, ...scripts].join(" ").toLowerCase();
  const generator = document.querySelector('meta[name="generator"]')?.getAttribute("content") || "";
  const add = (arr, name, confidence = "Alta", version = "") => arr.push({ name, confidence, version });

  const cms = [], tema = [], plugins = [], frameworks = [], libs = [], ui = [], analytics = [], cdn = [], fonts = [], server = [], misc = [];

  // CMS
  const isWP = h.includes("wp-content") || h.includes("wp-includes") || /wordpress/i.test(generator);
  if (isWP) add(cms, "WordPress", "Alta", (/wordpress\s+([\d.]+)/i.exec(generator) || [])[1] || "");
  if (h.includes("shopify")) add(cms, "Shopify");
  if (h.includes("wix.com") || h.includes("wixstatic")) add(cms, "Wix");
  if (h.includes("squarespace")) add(cms, "Squarespace");
  if (h.includes("webflow")) add(cms, "Webflow");
  if (h.includes("drupal")) add(cms, "Drupal");
  if (h.includes("joomla")) add(cms, "Joomla");
  if (h.includes("next/static") || h.includes("__next") || h.includes("_next/")) add(cms, "Next.js");
  if (h.includes("nuxt") || h.includes("__nuxt")) add(cms, "Nuxt.js");
  if (h.includes("gatsby")) add(cms, "Gatsby");
  if (h.includes("prestashop")) add(cms, "PrestaShop");
  if (h.includes("magento")) add(cms, "Magento");
  if (h.includes("woocommerce")) add(cms, "WooCommerce");

  // TEMA WP
  if (isWP) {
    const themeMatch = rawHtml.match(/\/wp-content\/themes\/([^\/'"]+)/i);
    const themeName = (themeMatch?.[1] || "").toLowerCase();
    const themeVer = (/(?:child-theme|theme)\s*version['":\s]+([\d.]+)/i.exec(rawHtml) || [])[1] || "";
    if (themeName.includes("hello-elementor") || themeName.includes("hello_elementor")) add(tema, "Hello Elementor", "Alta", themeVer);
    else if (themeName.includes("astra")) add(tema, "Astra", "Alta", themeVer);
    else if (themeName.includes("generatepress")) add(tema, "GeneratePress", "Alta", themeVer);
    else if (themeName.includes("oceanwp")) add(tema, "OceanWP", "Alta", themeVer);
    else if (themeName.includes("flatsome")) add(tema, "Flatsome", "Alta", themeVer);
    else if (themeName.includes("neve")) add(tema, "Neve", "Alta", themeVer);
    else if (themeName.includes("kadence")) add(tema, "Kadence", "Alta", themeVer);
    else if (themeName.includes("divi")) add(tema, "Divi", "Alta", themeVer);
    else if (themeName) {
      const cleanName = themeName.replace(/[-_]/g, " ").replace(/\b\w/g, c => c.toUpperCase());
      tema.push({ name: "Tema: " + cleanName, confidence: "Alta", version: themeVer });
    }
  }

  // PLUGINS WP
  if (isWP) {
    if (h.includes("elementor")) add(plugins, "Elementor", "Alta", (/elementor['":\s\/]+([\d.]+)/i.exec(rawHtml) || [])[1] || "");
    if (h.includes("yoast") || h.includes("wpseo")) add(plugins, "Yoast SEO", "Alta");
    if (h.includes("rank-math") || h.includes("rankmath")) add(plugins, "Rank Math", "Alta");
    if (h.includes("wpforms")) add(plugins, "WPForms", "Alta", (/wpforms['":\s\/]+([\d.]+)/i.exec(rawHtml) || [])[1] || "");
    if (h.includes("contact-form-7") || h.includes("wpcf7")) add(plugins, "Contact Form 7", "Alta");
    if (h.includes("akismet")) add(plugins, "Akismet", "Alta");
    if (h.includes("elementskit")) add(plugins, "ElementsKit", "Alta");
    if (h.includes("wpml")) add(plugins, "WPML", "Alta");
    if (h.includes("pixelyoursite")) add(plugins, "PixelYourSite", "Alta");
    if (h.includes("moove-gdpr") || h.includes("moove_gdpr")) add(plugins, "Moove GDPR", "Alta");
    if (h.includes("google-site-kit") || h.includes("googlesitekit")) add(plugins, "Site Kit", "Alta");
    if (h.includes("joinchat") || h.includes("join-chat")) add(plugins, "Joinchat", "Alta");
    if (h.includes("wp-rocket")) add(plugins, "WP Rocket", "Alta");
    if (h.includes("wordfence")) add(plugins, "Wordfence", "Alta");
    if (h.includes("cookieyes")) add(plugins, "CookieYes", "Alta");
    if (h.includes("cookiebot")) add(plugins, "Cookiebot", "Alta");
  }

  // FRAMEWORKS JS
  if (!isWP && (h.includes("react") || h.includes("reactdom"))) add(frameworks, "React", "Media", (/react[@\/]([\d.]+)/i.exec(allSrc) || [])[1] || "");
  if (h.includes("vue.js") || h.includes("data-v-")) add(frameworks, "Vue.js", "Media");
  if (h.includes("ng-version") || h.includes("angular.min")) add(frameworks, "Angular", "Media");
  if (h.includes("styled-component")) add(frameworks, "styled-components", "Alta");
  if (h.includes("emotion")) add(frameworks, "Emotion", "Alta");
  if (h.includes("react-router")) add(frameworks, "React Router", "Alta");
  if (h.includes("framer-motion")) add(frameworks, "Framer Motion", "Alta");
  if (h.includes("backbone.js") || h.includes("backbone.min")) add(frameworks, "Backbone.js", "Alta", (/backbone[.@\/]([\d.]+)/i.exec(allSrc) || [])[1] || "");
  if (h.includes("marionette")) add(frameworks, "Marionette.js", "Alta");

  // LIBRERÍAS
  if (h.includes("jquery")) add(libs, "jQuery", "Alta", (/jquery[.-]([\d.]+)/i.exec(allSrc) || [])[1] || "");
  if (h.includes("jquery-migrate")) add(libs, "jQuery Migrate", "Alta");
  if (h.includes("jquery.ui") || h.includes("jquery-ui")) add(libs, "jQuery UI", "Alta");
  if (h.includes("swiper")) add(libs, "Swiper", "Alta", (/swiper[@\/]([\d.]+)/i.exec(allSrc) || [])[1] || "");
  if (h.includes("gsap") || h.includes("greensock")) add(libs, "GSAP", "Alta");
  if (h.includes("chart.js") || h.includes("chartjs")) add(libs, "Chart.js", "Alta");
  if (h.includes("moment.js") || h.includes("moment.min")) add(libs, "Moment.js", "Alta");
  if (h.includes("underscore.js") || h.includes("underscore.min")) add(libs, "Underscore.js", "Alta");
  if (h.includes("select2")) add(libs, "Select2", "Alta");
  if (h.includes("tippy")) add(libs, "Tippy.js", "Alta");
  if (h.includes("nprogress")) add(libs, "NProgress", "Alta");
  if (h.includes("plupload")) add(libs, "Plupload", "Alta");
  if (h.includes("tinymce")) add(libs, "TinyMCE", "Alta");
  if (h.includes("twemoji")) add(libs, "Twitter Emoji (Twemoji)", "Alta");
  if (h.includes("mediaelement")) add(libs, "MediaElement.js", "Alta");
  if (h.includes("popper.js") || h.includes("@popperjs")) add(libs, "Popper", "Alta");

  // UI
  if (h.includes("bootstrap")) add(ui, "Bootstrap", "Alta", (/bootstrap[.-]([\d.]+)/i.exec(allSrc) || [])[1] || "");
  if (h.includes("tailwind")) add(ui, "Tailwind CSS", "Alta");
  if (h.includes("materialui") || h.includes("@mui/")) add(ui, "Material UI", "Alta");

  // ANALYTICS
  if (h.includes("google-analytics") || h.includes("gtag(") || h.includes("analytics.js")) add(analytics, "Google Analytics", "Alta");
  if (h.includes("googletagmanager") || h.includes("gtm.js")) add(analytics, "Google Tag Manager", "Alta");
  if (h.includes("hotjar")) add(analytics, "Hotjar", "Alta");
  if (h.includes("fbq(") || h.includes("fbevents.js")) add(analytics, "Facebook Pixel", "Alta");
  if (h.includes("doubleclick") || h.includes("floodlight")) add(analytics, "DoubleClick Floodlight", "Alta");
  if (h.includes("clarity.ms")) add(analytics, "Microsoft Clarity", "Alta");
  if (h.includes("crisp.chat")) add(analytics, "Crisp Chat", "Alta");
  if (h.includes("intercom")) add(analytics, "Intercom", "Alta");
  if (h.includes("tawk.to")) add(analytics, "Tawk.to", "Alta");
  if (h.includes("hubspot")) add(analytics, "HubSpot", "Alta");
  if (h.includes("mailchimp")) add(analytics, "Mailchimp", "Alta");
  if (h.includes("mixpanel")) add(analytics, "Mixpanel", "Alta");
  if (h.includes("tiktok") && (h.includes("pixel") || h.includes("ttq"))) add(analytics, "TikTok Pixel", "Alta");
  if (h.includes("joinchat") || h.includes("wa.me")) add(analytics, "WhatsApp Business", "Alta");

  // CDN
  if (h.includes("cdnjs.cloudflare")) add(cdn, "cdnjs", "Alta");
  if (h.includes("jsdelivr")) add(cdn, "jsDelivr", "Alta");
  if (h.includes("unpkg.com")) add(cdn, "unpkg", "Alta");

  // FUENTES
  if (h.includes("fonts.googleapis.com") || h.includes("fonts.gstatic.com")) add(fonts, "Google Font API", "Alta");
  if (h.includes("font-awesome") || h.includes("fontawesome")) add(fonts, "Font Awesome", "Alta", (/font.awesome[.-\/]([\d.]+)/i.exec(allSrc) || [])[1] || "");

  // SERVIDOR
  if (h.includes("cloudflare")) add(server, "Cloudflare", "Alta");
  if (h.includes("netlify")) add(server, "Netlify", "Alta");
  if (h.includes("_vercel") || h.includes("vercel.app")) add(server, "Vercel", "Alta");
  if (h.includes("amazonaws.com")) add(server, "AWS", "Alta");
  if (h.includes("github.io")) add(server, "GitHub Pages", "Alta");
  if (h.includes("firebase")) add(server, "Firebase", "Alta");
  if (h.includes("wp-engine")) add(server, "WP Engine", "Alta");
  if (h.includes("hostinger")) add(server, "Hostinger", "Alta");
  if (h.includes("litespeed")) add(server, "LiteSpeed", "Alta");

  // MISC
  if (h.includes("php")) add(misc, "PHP", "Media", (/php\/([\d.]+)/i.exec(rawHtml) || [])[1] || "");
  if (isWP || h.includes("mysql")) add(misc, "MySQL", "Media");
  if (h.includes("/feed/") || h.includes("rss+xml")) add(misc, "RSS", "Alta");

  return { cms, tema, plugins, frameworks, libs, ui, analytics, cdn, fonts, server, misc };
}
