<<<<<<< HEAD
// content.js v3.3 — extrae información completa de la página
// © Conexión Digital MM — CC BY-NC 4.0
=======
// content.js — se ejecuta en la página activa y extrae toda la información
// Este script tiene acceso completo al DOM de la página, igual que Wappalyzer
>>>>>>> 9f98082cddfc4e8511121b1c76c97b44e7fcecfa

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "analyze") {
    try {
      const data = extractPageData();
      sendResponse({ success: true, data });
    } catch (e) {
      sendResponse({ success: false, error: e.message });
    }
  }
<<<<<<< HEAD
  return true;
=======
  return true; // mantener canal abierto para respuesta async
>>>>>>> 9f98082cddfc4e8511121b1c76c97b44e7fcecfa
});

function extractPageData() {
  const html = document.documentElement.innerHTML;
  const h = html.toLowerCase();

<<<<<<< HEAD
=======
  // ── META HELPER ──────────────────────────────────────
>>>>>>> 9f98082cddfc4e8511121b1c76c97b44e7fcecfa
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
<<<<<<< HEAD

  // H1s — capturar texto Y xpath/selector para mostrar en UI
  const h1elements = [...document.querySelectorAll("h1")];
  const h1s = h1elements.map(e => e.innerText?.trim()).filter(Boolean);
  // Datos detallados de headings para mostrar en SEO tab
  const headingsDetail = {
    h1: h1elements.map(e => ({
      text: e.innerText?.trim() || "",
      chars: (e.innerText?.trim() || "").length,
      classes: e.className || "",
    })),
    h2: [...document.querySelectorAll("h2")].slice(0, 10).map(e => ({
      text: (e.innerText?.trim() || "").substring(0, 80),
      chars: (e.innerText?.trim() || "").length,
    })),
    h3: [...document.querySelectorAll("h3")].slice(0, 8).map(e => ({
      text: (e.innerText?.trim() || "").substring(0, 80),
      chars: (e.innerText?.trim() || "").length,
    })),
  };

=======
  const h1els = [...document.querySelectorAll("h1")].map(e => e.innerText?.trim()).filter(Boolean);
>>>>>>> 9f98082cddfc4e8511121b1c76c97b44e7fcecfa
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

<<<<<<< HEAD
  // ── IMÁGENES — detalladas ────────────────────────────
  const imgs = [...document.querySelectorAll("img")];
  const imgTotal = imgs.length;
  // Imágenes sin alt — guardar src para mostrar en UI
  const imgsSinAlt = imgs
    .filter(i => !i.getAttribute("alt") || i.getAttribute("alt").trim() === "")
    .slice(0, 10)
    .map(i => ({
      src: (i.getAttribute("src") || "").substring(0, 80),
      width: i.naturalWidth || i.width || 0,
      height: i.naturalHeight || i.height || 0,
    }));
  const imgSinAlt = imgs.filter(i => !i.getAttribute("alt") || i.getAttribute("alt").trim() === "").length;
=======
  // ── IMÁGENES ─────────────────────────────────────────
  const imgs = [...document.querySelectorAll("img")];
  const imgTotal = imgs.length;
  const imgSinAlt = imgs.filter(i => !i.getAttribute("alt")).length;
>>>>>>> 9f98082cddfc4e8511121b1c76c97b44e7fcecfa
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
<<<<<<< HEAD
    h1s, h2count, h3count,
    headingsDetail,
    og_title, og_desc, og_image, og_url,
    tw_card, tw_title, tw_desc,
    schemaTypes, schemaData,
    images: {
      total: imgTotal,
      sinAlt: imgSinAlt,
      sinAltList: imgsSinAlt,
      webp: imgWebp,
      lazy: imgLazy
    },
=======
    h1s: h1els, h2count, h3count,
    og_title, og_desc, og_image, og_url,
    tw_card, tw_title, tw_desc,
    schemaTypes, schemaData,
    images: { total: imgTotal, sinAlt: imgSinAlt, webp: imgWebp, lazy: imgLazy },
>>>>>>> 9f98082cddfc4e8511121b1c76c97b44e7fcecfa
    wordCount,
    links,
    security: { isHttps, hasCookiePolicy, hasPrivacy, hasViewport, hasFavicon },
    technologies,
  };
}

function detectTech(h, rawHtml, pageUrl) {
  const stylesheets = [...document.querySelectorAll('link[rel="stylesheet"]')].map(l => l.getAttribute("href") || "");
  const scripts = [...document.querySelectorAll("script[src]")].map(s => s.getAttribute("src") || "");
<<<<<<< HEAD
  const inlineScripts = [...document.querySelectorAll("script:not([src])")].map(s => s.textContent || "").join(" ").toLowerCase();
  const allSrc = [...stylesheets, ...scripts].join(" ").toLowerCase();
  const generator = document.querySelector('meta[name="generator"]')?.getAttribute("content") || "";
  // Leer variables globales JS para detección más precisa
  let globalVars = "";
  try { globalVars = Object.keys(window).join(" ").toLowerCase(); } catch(e) {}

=======
  const allSrc = [...stylesheets, ...scripts].join(" ").toLowerCase();
  const generator = document.querySelector('meta[name="generator"]')?.getAttribute("content") || "";
>>>>>>> 9f98082cddfc4e8511121b1c76c97b44e7fcecfa
  const add = (arr, name, confidence = "Alta", version = "") => arr.push({ name, confidence, version });

  const cms = [], tema = [], plugins = [], frameworks = [], libs = [], ui = [], analytics = [], cdn = [], fonts = [], server = [], misc = [];

<<<<<<< HEAD
  // ── CMS ──────────────────────────────────────────────
=======
  // CMS
>>>>>>> 9f98082cddfc4e8511121b1c76c97b44e7fcecfa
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

<<<<<<< HEAD
  // ── TEMA WP ──────────────────────────────────────────
  if (isWP) {
    const themeMatch = rawHtml.match(/\/wp-content\/themes\/([^\/'\"]+)/i);
    const themeName = (themeMatch?.[1] || "").toLowerCase();
    const themeVer = (/(?:child-theme|theme)\s*version['\":\s]+([\d.]+)/i.exec(rawHtml) || [])[1] || "";
=======
  // TEMA WP
  if (isWP) {
    const themeMatch = rawHtml.match(/\/wp-content\/themes\/([^\/'"]+)/i);
    const themeName = (themeMatch?.[1] || "").toLowerCase();
    const themeVer = (/(?:child-theme|theme)\s*version['":\s]+([\d.]+)/i.exec(rawHtml) || [])[1] || "";
>>>>>>> 9f98082cddfc4e8511121b1c76c97b44e7fcecfa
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

<<<<<<< HEAD
  // ── PLUGINS WP ───────────────────────────────────────
  if (isWP) {
    if (h.includes("elementor")) add(plugins, "Elementor", "Alta", (/elementor['\":\s\/]+([\d.]+)/i.exec(rawHtml) || [])[1] || "");
    if (h.includes("yoast") || h.includes("wpseo")) add(plugins, "Yoast SEO", "Alta");
    if (h.includes("rank-math") || h.includes("rankmath")) add(plugins, "Rank Math", "Alta");
    if (h.includes("wpforms")) add(plugins, "WPForms", "Alta", (/wpforms['\":\s\/]+([\d.]+)/i.exec(rawHtml) || [])[1] || "");
=======
  // PLUGINS WP
  if (isWP) {
    if (h.includes("elementor")) add(plugins, "Elementor", "Alta", (/elementor['":\s\/]+([\d.]+)/i.exec(rawHtml) || [])[1] || "");
    if (h.includes("yoast") || h.includes("wpseo")) add(plugins, "Yoast SEO", "Alta");
    if (h.includes("rank-math") || h.includes("rankmath")) add(plugins, "Rank Math", "Alta");
    if (h.includes("wpforms")) add(plugins, "WPForms", "Alta", (/wpforms['":\s\/]+([\d.]+)/i.exec(rawHtml) || [])[1] || "");
>>>>>>> 9f98082cddfc4e8511121b1c76c97b44e7fcecfa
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

<<<<<<< HEAD
  // ── FRAMEWORKS JS ────────────────────────────────────
  // React — detectar por múltiples señales
  const hasReact = h.includes("react") || h.includes("reactdom") ||
    globalVars.includes("react") || allSrc.includes("react") ||
    h.includes("__reactfiber") || h.includes("_reactrootcontainer");
  if (hasReact && !isWP) add(frameworks, "React", "Media", (/react[@\/]([\d.]+)/i.exec(allSrc) || [])[1] || "");

  // Angular — ng-version attribute o scripts
  const hasAngular = h.includes("ng-version") || h.includes("angular.min") ||
    allSrc.includes("angular") || h.includes("zone.js") ||
    document.querySelector("[ng-version]") !== null;
  if (hasAngular) {
    const angularVersion = document.querySelector("[ng-version]")?.getAttribute("ng-version") || "";
    add(frameworks, "Angular", "Media", angularVersion);
    // Zone.js viene con Angular
    if (h.includes("zone.js") || allSrc.includes("zone.js")) add(frameworks, "Zone.js", "Alta", (/zone\.js[@\/]([\d.]+)/i.exec(allSrc) || [])[1] || "");
  }

  if (h.includes("vue.js") || h.includes("data-v-") || globalVars.includes("vue")) add(frameworks, "Vue.js", "Media");
  if (h.includes("styled-component")) add(frameworks, "styled-components", "Alta");
  if (h.includes("emotion") || allSrc.includes("emotion")) add(frameworks, "Emotion", "Alta");
  if (h.includes("react-router") || allSrc.includes("react-router")) add(frameworks, "React Router", "Alta");
  if (h.includes("framer-motion") || allSrc.includes("framer-motion")) add(frameworks, "Framer Motion", "Alta");
  if (h.includes("backbone.js") || h.includes("backbone.min")) add(frameworks, "Backbone.js", "Alta");
  if (h.includes("marionette")) add(frameworks, "Marionette.js", "Alta");

  // TypeScript — detectar por sourceMap o archivos .ts
  if (h.includes("typescript") || allSrc.includes(".ts?") || allSrc.includes("typescript") ||
      h.includes("sourcemappingurl") && (allSrc.includes(".ts"))) {
    add(frameworks, "TypeScript", "Media");
  }

  // ── LIBRERÍAS ─────────────────────────────────────────
=======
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
>>>>>>> 9f98082cddfc4e8511121b1c76c97b44e7fcecfa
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
<<<<<<< HEAD
  if (h.includes("tinymce")) add(libs, "TinyMCE", "Alta");
  if (h.includes("mediaelement")) add(libs, "MediaElement.js", "Alta");
  if (h.includes("popper.js") || h.includes("@popperjs")) add(libs, "Popper", "Alta");

  // Lodash — muy común en apps React/Angular
  const hasLodash = allSrc.includes("lodash") || h.includes("lodash") ||
    globalVars.includes("lodash") || inlineScripts.includes("lodash");
  if (hasLodash) add(libs, "Lodash", "Alta", (/lodash[@\/]([\d.]+)/i.exec(allSrc) || [])[1] || "");

  // LottieFiles
  if (h.includes("lottie") || allSrc.includes("lottie")) {
    const lottieVer = (/lottie[^'"]*[@\/]([\d.]+)/i.exec(allSrc) || [])[1] || "";
    add(libs, "LottieFiles", "Alta", lottieVer);
  }

  // lit-html / lit-element (Web Components)
  if (h.includes("lit-html") || allSrc.includes("lit-html")) add(libs, "lit-html", "Alta", (/lit-html[@\/]([\d.]+)/i.exec(allSrc) || [])[1] || "");
  if (h.includes("lit-element") || allSrc.includes("lit-element")) add(libs, "lit-element", "Alta", (/lit-element[@\/]([\d.]+)/i.exec(allSrc) || [])[1] || "");
  if ((h.includes("\"lit\"") || allSrc.includes("/lit@") || allSrc.includes("/lit/")) && !h.includes("lit-html") && !h.includes("lit-element")) add(libs, "Lit", "Alta");

  // Quill — editor de texto enriquecido
  if (h.includes("quill") || allSrc.includes("quill")) add(libs, "Quill", "Alta", (/quill[@\/]([\d.]+)/i.exec(allSrc) || [])[1] || "");

  // Closure Library (Google)
  if (h.includes("closure") || allSrc.includes("closure") || inlineScripts.includes("goog.require") || inlineScripts.includes("goog.provide")) add(libs, "Closure Library", "Alta");

  // XRegExp
  if (h.includes("xregexp") || allSrc.includes("xregexp")) add(libs, "XRegExp", "Alta", (/xregexp[@\/]([\d.]+)/i.exec(allSrc) || [])[1] || "");

  // Axios
  if (h.includes("axios") || allSrc.includes("axios")) add(libs, "Axios", "Alta");

  // D3.js
  if (allSrc.includes("d3.js") || allSrc.includes("d3.min") || allSrc.includes("/d3@") || globalVars.includes(" d3 ")) add(libs, "D3.js", "Alta");

  // Three.js
  if (allSrc.includes("three.js") || allSrc.includes("three.min") || globalVars.includes("three")) add(libs, "Three.js", "Alta");

  // ── UI FRAMEWORKS ─────────────────────────────────────
  if (h.includes("bootstrap")) add(ui, "Bootstrap", "Alta", (/bootstrap[.-]([\d.]+)/i.exec(allSrc) || [])[1] || "");
  if (h.includes("tailwind")) add(ui, "Tailwind CSS", "Alta");
  if (h.includes("materialui") || h.includes("@mui/") || allSrc.includes("@mui")) add(ui, "Material UI", "Alta");
  if (allSrc.includes("antd") || h.includes("ant-design")) add(ui, "Ant Design", "Alta");
  if (allSrc.includes("chakra") || h.includes("chakra-ui")) add(ui, "Chakra UI", "Alta");

  // ── ANALYTICS ─────────────────────────────────────────
=======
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
>>>>>>> 9f98082cddfc4e8511121b1c76c97b44e7fcecfa
  if (h.includes("google-analytics") || h.includes("gtag(") || h.includes("analytics.js")) add(analytics, "Google Analytics", "Alta");
  if (h.includes("googletagmanager") || h.includes("gtm.js")) add(analytics, "Google Tag Manager", "Alta");
  if (h.includes("hotjar")) add(analytics, "Hotjar", "Alta");
  if (h.includes("fbq(") || h.includes("fbevents.js")) add(analytics, "Facebook Pixel", "Alta");
  if (h.includes("doubleclick") || h.includes("floodlight")) add(analytics, "DoubleClick Floodlight", "Alta");
<<<<<<< HEAD
  if (h.includes("clarity.ms") || allSrc.includes("clarity.ms")) add(analytics, "Microsoft Clarity", "Alta");
=======
  if (h.includes("clarity.ms")) add(analytics, "Microsoft Clarity", "Alta");
>>>>>>> 9f98082cddfc4e8511121b1c76c97b44e7fcecfa
  if (h.includes("crisp.chat")) add(analytics, "Crisp Chat", "Alta");
  if (h.includes("intercom")) add(analytics, "Intercom", "Alta");
  if (h.includes("tawk.to")) add(analytics, "Tawk.to", "Alta");
  if (h.includes("hubspot")) add(analytics, "HubSpot", "Alta");
  if (h.includes("mailchimp")) add(analytics, "Mailchimp", "Alta");
  if (h.includes("mixpanel")) add(analytics, "Mixpanel", "Alta");
  if (h.includes("tiktok") && (h.includes("pixel") || h.includes("ttq"))) add(analytics, "TikTok Pixel", "Alta");
  if (h.includes("joinchat") || h.includes("wa.me")) add(analytics, "WhatsApp Business", "Alta");
<<<<<<< HEAD
  if (h.includes("segment.com") || allSrc.includes("segment.com")) add(analytics, "Segment", "Alta");
  if (allSrc.includes("amplitude") || h.includes("amplitude")) add(analytics, "Amplitude", "Alta");

  // ── CDN ───────────────────────────────────────────────
=======

  // CDN
>>>>>>> 9f98082cddfc4e8511121b1c76c97b44e7fcecfa
  if (h.includes("cdnjs.cloudflare")) add(cdn, "cdnjs", "Alta");
  if (h.includes("jsdelivr")) add(cdn, "jsDelivr", "Alta");
  if (h.includes("unpkg.com")) add(cdn, "unpkg", "Alta");

<<<<<<< HEAD
  // ── FUENTES ───────────────────────────────────────────
  if (h.includes("fonts.googleapis.com") || h.includes("fonts.gstatic.com")) add(fonts, "Google Font API", "Alta");
  if (h.includes("font-awesome") || h.includes("fontawesome")) add(fonts, "Font Awesome", "Alta", (/font.awesome[.-\/]([\d.]+)/i.exec(allSrc) || [])[1] || "");
  if (allSrc.includes("typekit") || h.includes("typekit")) add(fonts, "Adobe Fonts (Typekit)", "Alta");

  // ── SERVIDOR ─────────────────────────────────────────
=======
  // FUENTES
  if (h.includes("fonts.googleapis.com") || h.includes("fonts.gstatic.com")) add(fonts, "Google Font API", "Alta");
  if (h.includes("font-awesome") || h.includes("fontawesome")) add(fonts, "Font Awesome", "Alta", (/font.awesome[.-\/]([\d.]+)/i.exec(allSrc) || [])[1] || "");

  // SERVIDOR
>>>>>>> 9f98082cddfc4e8511121b1c76c97b44e7fcecfa
  if (h.includes("cloudflare")) add(server, "Cloudflare", "Alta");
  if (h.includes("netlify")) add(server, "Netlify", "Alta");
  if (h.includes("_vercel") || h.includes("vercel.app")) add(server, "Vercel", "Alta");
  if (h.includes("amazonaws.com")) add(server, "AWS", "Alta");
  if (h.includes("github.io")) add(server, "GitHub Pages", "Alta");
  if (h.includes("firebase")) add(server, "Firebase", "Alta");
  if (h.includes("wp-engine")) add(server, "WP Engine", "Alta");
  if (h.includes("hostinger")) add(server, "Hostinger", "Alta");
  if (h.includes("litespeed")) add(server, "LiteSpeed", "Alta");

<<<<<<< HEAD
  // Detectar lenguaje de programación del servidor por extensiones/headers
  if (h.includes(".php") || h.includes("php")) add(misc, "PHP", "Media", (/php\/([\d.]+)/i.exec(rawHtml) || [])[1] || "");
  if (isWP || h.includes("mysql")) add(misc, "MySQL", "Media");
  if (h.includes("/feed/") || h.includes("rss+xml")) add(misc, "RSS", "Alta");

  // Lenguaje de programación
  if (allSrc.includes(".ts?") || allSrc.includes("typescript") || h.includes("lang=\"ts\"")) {
    if (!frameworks.find(f => f.name === "TypeScript")) add(misc, "TypeScript", "Media");
  }

  // HTTP/3 — detectar por preload hints o meta
  if (h.includes("http/3") || h.includes("h3-") || allSrc.includes("quic")) add(misc, "HTTP/3", "Media");

  // Open Graph protocol tag
  if (h.includes('prefix="og:') || h.includes("og:type")) add(misc, "Open Graph", "Alta");

=======
  // MISC
  if (h.includes("php")) add(misc, "PHP", "Media", (/php\/([\d.]+)/i.exec(rawHtml) || [])[1] || "");
  if (isWP || h.includes("mysql")) add(misc, "MySQL", "Media");
  if (h.includes("/feed/") || h.includes("rss+xml")) add(misc, "RSS", "Alta");

>>>>>>> 9f98082cddfc4e8511121b1c76c97b44e7fcecfa
  return { cms, tema, plugins, frameworks, libs, ui, analytics, cdn, fonts, server, misc };
}
