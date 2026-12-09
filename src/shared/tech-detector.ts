import type { TechCategories, TechCategoryKey, TechDetectionSignals } from "./types";

/**
 * Multi-layer Technology Detector (v4.0)
 * Uses 4 accurate signal layers — NEVER scans visible article text to avoid false positives:
 *  1. MAIN-world JS globals (window.__NEXT_DATA__, window.Shopify, window.jQuery, etc.)
 *  2. Loaded resource URLs (performance.getEntriesByType('resource') + script[src] + link[href])
 *  3. DOM structure, meta tags & inline <script> hints
 *  4. HTTP response headers (Server, X-Powered-By, CF-Ray, X-Vercel-Id, etc.)
 */
export function detectTechnologies(sig: TechDetectionSignals): TechCategories {
  const cats: TechCategories = {
    cms: [],
    tema: [],
    plugins: [],
    frameworks: [],
    libs: [],
    ui: [],
    analytics: [],
    cdn: [],
    fonts: [],
    server: [],
    misc: [],
  };

  const seen = new Set<string>();
  const add = (
    cat: TechCategoryKey,
    name: string,
    confidence: "Alta" | "Media" = "Alta",
    version = ""
  ) => {
    const key = `${cat}:${name.toLowerCase()}`;
    if (seen.has(key)) {
      if (version) {
        const existing = cats[cat].find((i) => i.name.toLowerCase() === name.toLowerCase());
        if (existing && !existing.version) existing.version = version;
      }
      return;
    }
    seen.add(key);
    cats[cat].push({ name, confidence, version: version || undefined });
  };

  const urls = [...sig.stylesheets, ...sig.scripts, ...sig.resourceUrls]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  const scriptsStr = sig.scripts.join(" ").toLowerCase();
  const stylesStr = sig.stylesheets.join(" ").toLowerCase();
  const inline = (sig.inlineScriptHints || "").toLowerCase();
  const gen = (sig.metaGenerator || "").toLowerCase();
  const g = sig.globals || {};
  const d = sig.domSignals || {};
  const hdr = sig.headers || {};
  const serverHdr = (hdr["server"] || "").toLowerCase();
  const poweredBy = (hdr["x-powered-by"] || "").toLowerCase();
  const xGenerator = (hdr["x-generator"] || "").toLowerCase();
  const altSvc = (hdr["alt-svc"] || "").toLowerCase();

  const hasGlobal = (k: string) => Boolean(g[k]);
  const globalVer = (k: string) => (typeof g[k] === "string" ? (g[k] as string) : "");
  const hasDom = (k: string) => Boolean(d[k]);
  const domVal = (k: string) => (typeof d[k] === "string" ? (d[k] as string) : "");
  const rxVer = (re: RegExp, target = urls) => (re.exec(target) || [])[1] || "";

  // ── 1. CMS & E-COMMERCE ─────────────────────────────────────────
  const isWP =
    urls.includes("/wp-content/") ||
    urls.includes("/wp-includes/") ||
    gen.includes("wordpress") ||
    hasGlobal("wp") ||
    hasDom("wpRestApi") ||
    sig.wpThemePaths.length > 0 ||
    sig.wpPluginPaths.length > 0;
  if (isWP) {
    add("cms", "WordPress", "Alta", rxVer(/wordpress\s+([\d.]+)/i, gen));
  }

  if (
    hasGlobal("Shopify") ||
    urls.includes("cdn.shopify.com") ||
    Boolean(hdr["x-shopify-stage"]) ||
    hasDom("shopifyMeta")
  ) {
    add("cms", "Shopify", "Alta");
  }

  if (
    hasGlobal("wixBiSession") ||
    urls.includes("static.wixstatic.com") ||
    urls.includes("static.parastorage.com") ||
    gen.includes("wix.com")
  ) {
    add("cms", "Wix", "Alta");
  }

  if (
    (hasGlobal("Static") && urls.includes("squarespace")) ||
    urls.includes("static1.squarespace.com") ||
    gen.includes("squarespace")
  ) {
    add("cms", "Squarespace", "Alta");
  }

  if (hasGlobal("Webflow") || hasDom("webflowAttr") || gen.includes("webflow") || urls.includes("website-files.com")) {
    add("cms", "Webflow", "Alta");
  }

  if (hasGlobal("Drupal") || gen.includes("drupal") || xGenerator.includes("drupal") || Boolean(hdr["x-drupal-cache"]) || urls.includes("/sites/default/files/")) {
    add("cms", "Drupal", "Alta", rxVer(/drupal\s+([\d.]+)/i, gen || xGenerator));
  }

  if (hasGlobal("Joomla") || gen.includes("joomla") || urls.includes("/media/jui/")) {
    add("cms", "Joomla", "Alta", rxVer(/joomla!?\s*([\d.]+)/i, gen));
  }

  if (hasGlobal("prestashop") || gen.includes("prestashop") || urls.includes("/modules/ps_")) {
    add("cms", "PrestaShop", "Alta");
  }

  if (hasGlobal("Mage") || (urls.includes("/static/version") && urls.includes("mage/")) || Boolean(hdr["x-magento-vary"])) {
    add("cms", "Magento", "Alta");
  }

  if (hasGlobal("wc_add_to_cart_params") || urls.includes("/plugins/woocommerce/") || hasDom("wooBodyClass")) {
    add("cms", "WooCommerce", "Alta", rxVer(/woocommerce[^'"]*ver=([\d.]+)/i, urls));
  }

  if (gen.includes("ghost") || Boolean(hdr["x-ghost-cache-status"])) {
    add("cms", "Ghost", "Alta", rxVer(/ghost\s+([\d.]+)/i, gen));
  }

  if (urls.includes("cdn.sanity.io")) add("cms", "Sanity", "Alta");
  if (urls.includes("images.ctfassets.net") || urls.includes("cdn.contentful.com")) add("cms", "Contentful", "Alta");
  if (urls.includes("framerusercontent.com") || gen.includes("framer")) add("cms", "Framer", "Alta");
  if (hasGlobal("VTEX") || urls.includes("vteximg.com.br") || urls.includes("vtexassets.com")) add("cms", "VTEX", "Alta");
  if ((hasGlobal("LS") && urls.includes("tiendanube")) || urls.includes("d26lpennugtm8s.cloudfront.net")) add("cms", "Tiendanube", "Alta");
  if (urls.includes("cdn2.hubspot.net/hubfs/") || gen.includes("hubspot")) add("cms", "HubSpot CMS", "Alta");
  if (urls.includes("/web/assets/") && (gen.includes("odoo") || urls.includes("odoo"))) add("cms", "Odoo", "Alta");
  if (urls.includes("cdn11.bigcommerce.com")) add("cms", "BigCommerce", "Alta");
  if (urls.includes("catalog/view/theme/")) add("cms", "OpenCart", "Alta");
  if (urls.includes("irp.cdn-website.com") || urls.includes("lirp.cdn-website.com")) add("cms", "Duda", "Alta");
  if (Boolean(hdr["x-wix-request-id"])) add("cms", "Wix", "Alta");

  // ── 2. WORDPRESS THEME & PLUGINS ────────────────────────────────
  if (isWP) {
    const knownThemes: [string, string][] = [
      ["hello-elementor", "Hello Elementor"],
      ["hello_elementor", "Hello Elementor"],
      ["astra", "Astra"],
      ["generatepress", "GeneratePress"],
      ["oceanwp", "OceanWP"],
      ["flatsome", "Flatsome"],
      ["neve", "Neve"],
      ["kadence", "Kadence"],
      ["divi", "Divi"],
      ["avada", "Avada"],
      ["woodmart", "WoodMart"],
      ["bricks", "Bricks"],
      ["blocksy", "Blocksy"],
      ["salient", "Salient"],
      ["betheme", "BeTheme"],
      ["enfold", "Enfold"],
    ];
    for (const rawTheme of sig.wpThemePaths) {
      const tn = rawTheme.toLowerCase();
      const hit = knownThemes.find(([k]) => tn.includes(k));
      if (hit) {
        add("tema", hit[1], "Alta");
      } else if (tn) {
        const clean = tn.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
        add("tema", clean, "Alta");
      }
    }

    const pluginMap: [string, string][] = [
      ["elementor-pro", "Elementor Pro"],
      ["pro-elements", "Elementor Pro"],
      ["elementor", "Elementor"],
      ["wordpress-seo", "Yoast SEO"],
      ["seo-by-rank-math", "Rank Math"],
      ["wpforms", "WPForms"],
      ["contact-form-7", "Contact Form 7"],
      ["akismet", "Akismet"],
      ["elementskit", "ElementsKit"],
      ["essential-addons-for-elementor", "Essential Addons"],
      ["happy-elementor-addons", "Happy Addons"],
      ["jet-elements", "JetElements"],
      ["jet-engine", "JetEngine"],
      ["sitepress-multilingual-cms", "WPML"],
      ["translatepress", "TranslatePress"],
      ["pixelyoursite", "PixelYourSite"],
      ["gdpr-cookie-compliance", "Moove GDPR"],
      ["complianz-gdpr", "Complianz GDPR"],
      ["google-site-kit", "Site Kit by Google"],
      ["creame-whatsapp-me", "Joinchat"],
      ["wp-whatsapp", "WP Social Chat"],
      ["wp-rocket", "WP Rocket"],
      ["sg-cachepress", "SiteGround Optimizer"],
      ["wordfence", "Wordfence"],
      ["cookie-law-info", "CookieYes"],
      ["cookiebot", "Cookiebot"],
      ["litespeed-cache", "LiteSpeed Cache"],
      ["wp-super-cache", "WP Super Cache"],
      ["wp-fastest-cache", "WP Fastest Cache"],
      ["js_composer", "WPBakery"],
      ["revslider", "Slider Revolution"],
      ["jetpack", "Jetpack"],
      ["polylang", "Polylang"],
      ["all-in-one-seo", "All in One SEO"],
      ["autoptimize", "Autoptimize"],
      ["w3-total-cache", "W3 Total Cache"],
      ["gravityforms", "Gravity Forms"],
      ["fluentform", "Fluent Forms"],
      ["forminator", "Forminator"],
      ["ninja-forms", "Ninja Forms"],
      ["popup-maker", "Popup Maker"],
      ["code-snippets", "Code Snippets"],
      ["advanced-custom-fields", "ACF"],
      ["wp-smushit", "Smush"],
      ["imagify", "Imagify"],
      ["ewww-image-optimizer", "EWWW Image Optimizer"],
      ["really-simple-ssl", "Really Simple SSL"],
      ["google-analytics-for-wordpress", "MonsterInsights"],
      ["duracelltomi-google-tag-manager", "GTM4WP"],
      ["tablepress", "TablePress"],
      ["brizy", "Brizy"],
      ["beaver-builder", "Beaver Builder"],
      ["oxygen", "Oxygen Builder"],
    ];

    const matchedSlugs = new Set<string>();
    const pluginJoined = sig.wpPluginPaths.join(" ").toLowerCase();
    for (const [slug, label] of pluginMap) {
      if (pluginJoined.includes(slug) || urls.includes(`/plugins/${slug}`)) {
        add("plugins", label, "Alta");
        matchedSlugs.add(slug);
      }
    }
    // Auto-include any additional loaded WP plugins detected in /wp-content/plugins/<slug>/
    for (const rawPlugin of sig.wpPluginPaths) {
      const slug = rawPlugin.toLowerCase();
      if (!slug || slug === "woocommerce") continue;
      const alreadyKnown = pluginMap.some(([k]) => slug.includes(k));
      if (!alreadyKnown && !matchedSlugs.has(slug)) {
        const clean = slug.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
        add("plugins", clean, "Media");
      }
    }
    if (hasGlobal("elementorFrontend") || hasDom("elementorDom")) add("plugins", "Elementor", "Alta");
    if (hasDom("yoastComment") || urls.includes("wpseo")) add("plugins", "Yoast SEO", "Alta");
    if (hasDom("rankMathComment") || urls.includes("rank-math")) add("plugins", "Rank Math", "Alta");
    if (hasDom("cf7Dom")) add("plugins", "Contact Form 7", "Alta");
    if (hasDom("wpformsDom")) add("plugins", "WPForms", "Alta");
  }

  // ── 3. FRAMEWORKS JS / META-FRAMEWORKS ──────────────────────────
  if (hasGlobal("__NEXT_DATA__") || hasDom("nextData") || urls.includes("/_next/static/") || poweredBy.includes("next.js")) {
    add("frameworks", "Next.js", "Alta", globalVer("__NEXT_DATA__"));
  }
  if (hasGlobal("__NUXT__") || hasDom("nuxtRoot") || urls.includes("/_nuxt/")) {
    add("frameworks", "Nuxt.js", "Alta");
  }
  if (hasDom("astroAttr") || gen.includes("astro") || urls.includes("/_astro/")) {
    add("frameworks", "Astro", "Alta", rxVer(/astro\s+v?([\d.]+)/i, gen));
  }
  if (hasGlobal("___gatsby") || hasDom("gatsbyRoot") || gen.includes("gatsby")) {
    add("frameworks", "Gatsby", "Alta");
  }
  if (hasGlobal("__remixContext") || inline.includes("__remixcontext")) {
    add("frameworks", "Remix", "Alta");
  }
  if (hasGlobal("__sveltekit") || hasDom("svelteClass") || urls.includes("/_app/immutable/")) {
    add("frameworks", "SvelteKit", "Alta");
  }
  if (
    hasGlobal("React") ||
    hasGlobal("__REACT_DEVTOOLS_GLOBAL_HOOK__") ||
    hasDom("reactRoot") ||
    hasDom("reactFiber") ||
    scriptsStr.includes("react-dom") ||
    scriptsStr.includes("/react.")
  ) {
    add("frameworks", "React", "Alta", globalVer("React") || rxVer(/react[@\/-]([\d.]+)/i, scriptsStr));
  }
  if (hasGlobal("Vue") || hasGlobal("__VUE__") || hasDom("vueAttr") || scriptsStr.includes("vue.runtime") || scriptsStr.includes("vue.global")) {
    add("frameworks", "Vue.js", "Alta", globalVer("Vue"));
  }
  if (hasGlobal("ng") || hasGlobal("angular") || hasDom("ngVersion") || scriptsStr.includes("angular")) {
    add("frameworks", "Angular", "Alta", domVal("ngVersion") || globalVer("angular"));
  }
  if (hasGlobal("Alpine") || hasDom("alpineAttr")) {
    add("frameworks", "Alpine.js", "Alta", globalVer("Alpine"));
  }
  if (hasGlobal("htmx") || hasDom("htmxAttr")) {
    add("frameworks", "HTMX", "Alta");
  }
  if (hasGlobal("Livewire") || hasDom("livewireAttr")) {
    add("frameworks", "Laravel Livewire", "Alta");
  }
  if (hasDom("viteClient") || urls.includes("/@vite/") || scriptsStr.includes("vite")) {
    add("frameworks", "Vite", "Media");
  }
  if (hasDom("styledComponents") || scriptsStr.includes("styled-components")) {
    add("frameworks", "styled-components", "Alta");
  }
  if (hasDom("emotionStyle") || scriptsStr.includes("emotion")) {
    add("frameworks", "Emotion", "Alta");
  }

  // ── 4. LIBRERÍAS JS ─────────────────────────────────────────────
  if (hasGlobal("jQuery") || scriptsStr.includes("jquery")) {
    add("libs", "jQuery", "Alta", globalVer("jQuery") || rxVer(/jquery[.-]([\d.]+)/i, scriptsStr));
  }
  if (scriptsStr.includes("jquery-migrate")) add("libs", "jQuery Migrate", "Alta");
  if (scriptsStr.includes("jquery-ui") || scriptsStr.includes("jquery.ui")) add("libs", "jQuery UI", "Alta");
  if (hasGlobal("Swiper") || urls.includes("swiper")) {
    add("libs", "Swiper", "Alta", rxVer(/swiper[@\/-]([\d.]+)/i, urls));
  }
  if (hasGlobal("gsap") || scriptsStr.includes("gsap") || scriptsStr.includes("greensock")) {
    add("libs", "GSAP", "Alta", globalVer("gsap") || rxVer(/gsap[@\/-]([\d.]+)/i, scriptsStr));
  }
  if (hasGlobal("THREE") || scriptsStr.includes("three.min") || scriptsStr.includes("three.module")) {
    add("libs", "Three.js", "Alta", globalVer("THREE"));
  }
  if (hasGlobal("d3") || scriptsStr.includes("/d3.") || scriptsStr.includes("/d3@")) {
    add("libs", "D3.js", "Alta", globalVer("d3"));
  }
  if (hasGlobal("Chart") || scriptsStr.includes("chart.js") || scriptsStr.includes("chart.umd")) {
    add("libs", "Chart.js", "Alta");
  }
  if (hasGlobal("lottie") || scriptsStr.includes("lottie")) {
    add("libs", "LottieFiles", "Alta");
  }
  if (hasGlobal("lodash") || scriptsStr.includes("lodash")) {
    add("libs", "Lodash", "Alta", globalVer("lodash"));
  }
  if (hasGlobal("axios") || scriptsStr.includes("axios")) add("libs", "Axios", "Alta");
  if (hasGlobal("Quill") || urls.includes("quill")) add("libs", "Quill", "Alta");
  if (hasGlobal("tinymce") || scriptsStr.includes("tinymce")) add("libs", "TinyMCE", "Alta");
  if (hasGlobal("moment") || scriptsStr.includes("moment.min")) add("libs", "Moment.js", "Alta");
  if (scriptsStr.includes("popper") || scriptsStr.includes("@popperjs")) add("libs", "Popper", "Alta");
  if (scriptsStr.includes("tippy")) add("libs", "Tippy.js", "Alta");
  if (scriptsStr.includes("select2") || stylesStr.includes("select2")) add("libs", "Select2", "Alta");
  if (hasDom("slickDom") || urls.includes("slick.min") || urls.includes("slick-carousel")) add("libs", "Slick Carousel", "Alta");
  if (hasDom("owlDom") || urls.includes("owl.carousel")) add("libs", "Owl Carousel", "Alta");
  if (urls.includes("splide")) add("libs", "Splide", "Alta");
  if (urls.includes("fancybox")) add("libs", "Fancybox", "Alta");
  if (hasDom("aosDom") || urls.includes("/aos.")) add("libs", "AOS (Animate on Scroll)", "Alta");
  if (stylesStr.includes("animate.min.css") || stylesStr.includes("animate.css")) add("libs", "Animate.css", "Alta");
  if (urls.includes("isotope")) add("libs", "Isotope", "Alta");
  if (urls.includes("masonry")) add("libs", "Masonry", "Alta");
  if (hasDom("leafletDom") || urls.includes("leaflet")) add("libs", "Leaflet", "Alta");
  if (urls.includes("mapbox-gl")) add("libs", "Mapbox GL", "Alta");

  // ── 5. CSS / UI FRAMEWORKS ──────────────────────────────────────
  if (
    hasGlobal("bootstrap") ||
    stylesStr.includes("bootstrap") ||
    scriptsStr.includes("bootstrap") ||
    hasDom("bootstrapCssVar")
  ) {
    add("ui", "Bootstrap", "Alta", rxVer(/bootstrap[@\/.-]([\d.]+)/i, urls));
  }
  if (stylesStr.includes("tailwind") || hasDom("tailwindCssVar")) {
    add("ui", "Tailwind CSS", "Alta");
  }
  if (hasDom("muiStyle") || urls.includes("@mui")) add("ui", "Material UI", "Alta");
  if (hasDom("chakraStyle") || urls.includes("chakra-ui")) add("ui", "Chakra UI", "Alta");
  if (hasDom("antdClass") || urls.includes("antd")) add("ui", "Ant Design", "Alta");
  if (stylesStr.includes("bulma")) add("ui", "Bulma", "Alta");

  // ── 6. ANALYTICS, MARKETING & PAYMENTS ──────────────────────────
  if (
    hasGlobal("gtag") ||
    urls.includes("googletagmanager.com/gtag/js") ||
    urls.includes("google-analytics.com") ||
    inline.includes("gtag(")
  ) {
    add("analytics", "Google Analytics", "Alta");
  }
  if (hasGlobal("google_tag_manager") || urls.includes("googletagmanager.com/gtm.js")) {
    add("analytics", "Google Tag Manager", "Alta");
  }
  if (hasGlobal("fbq") || (urls.includes("connect.facebook.net") && urls.includes("fbevents"))) {
    add("analytics", "Meta Pixel", "Alta");
  }
  if (hasGlobal("ttq") || urls.includes("analytics.tiktok.com")) {
    add("analytics", "TikTok Pixel", "Alta");
  }
  if (hasGlobal("clarity") || urls.includes("clarity.ms")) {
    add("analytics", "Microsoft Clarity", "Alta");
  }
  if (hasGlobal("hj") || urls.includes("static.hotjar.com")) {
    add("analytics", "Hotjar", "Alta");
  }
  if (hasGlobal("posthog") || urls.includes("posthog.com")) {
    add("analytics", "PostHog", "Alta");
  }
  if (hasGlobal("plausible") || urls.includes("plausible.io")) {
    add("analytics", "Plausible Analytics", "Alta");
  }
  if (hasGlobal("Sentry") || hasGlobal("__SENTRY__") || urls.includes("sentry-cdn.com") || urls.includes("browser.sentry-cdn")) {
    add("analytics", "Sentry", "Alta");
  }
  if (hasGlobal("Intercom") || urls.includes("widget.intercom.io")) add("analytics", "Intercom", "Alta");
  if (hasGlobal("$crisp") || urls.includes("client.crisp.chat")) add("analytics", "Crisp Chat", "Alta");
  if (hasGlobal("Tawk_API") || urls.includes("embed.tawk.to")) add("analytics", "Tawk.to", "Alta");
  if (hasGlobal("zE") || urls.includes("static.zdassets.com")) add("analytics", "Zendesk", "Alta");
  if (hasGlobal("_hsq") || urls.includes("js.hs-scripts.com") || urls.includes("js.hubspot.com")) add("analytics", "HubSpot", "Alta");
  if (urls.includes("chimpstatic.com") || urls.includes("list-manage.com")) add("analytics", "Mailchimp", "Alta");
  if (hasGlobal("_learnq") || urls.includes("static.klaviyo.com")) add("analytics", "Klaviyo", "Alta");
  if (hasGlobal("mixpanel") || urls.includes("cdn.mxpnl.com")) add("analytics", "Mixpanel", "Alta");
  if (hasGlobal("analytics") && urls.includes("cdn.segment.com")) add("analytics", "Segment", "Alta");
  if (hasGlobal("amplitude") || urls.includes("cdn.amplitude.com")) add("analytics", "Amplitude", "Alta");
  if (urls.includes("wa.me") || urls.includes("joinchat") || hasDom("whatsappLink")) add("analytics", "WhatsApp Business", "Alta");
  if (hasGlobal("Stripe") || urls.includes("js.stripe.com")) add("analytics", "Stripe", "Alta");
  if (hasGlobal("MercadoPago") || urls.includes("sdk.mercadopago.com") || urls.includes("mercadopago")) add("analytics", "Mercado Pago", "Alta");
  if (urls.includes("paypal.com/sdk")) add("analytics", "PayPal", "Alta");
  if (urls.includes("checkout.culqi.com")) add("analytics", "Culqi", "Alta");
  if (urls.includes("vnforapps.com") || urls.includes("niubiz")) add("analytics", "Niubiz", "Alta");
  if (urls.includes("izipay")) add("analytics", "Izipay", "Alta");
  if (urls.includes("payu.com") || urls.includes("payulatam")) add("analytics", "PayU", "Alta");
  if (urls.includes("googleadservices.com") || inline.includes("aw-")) add("analytics", "Google Ads", "Alta");
  if (urls.includes("googlesyndication.com/pagead")) add("analytics", "Google AdSense", "Alta");
  if (urls.includes("snap.licdn.com") || urls.includes("px.ads.linkedin.com")) add("analytics", "LinkedIn Insight Tag", "Alta");
  if (urls.includes("s.pinimg.com/ct/core.js")) add("analytics", "Pinterest Tag", "Alta");
  if (urls.includes("matomo.js") || urls.includes("piwik.js")) add("analytics", "Matomo", "Alta");
  if (urls.includes("cdn.cookieyes.com") || urls.includes("cookieyes")) add("analytics", "CookieYes", "Alta");
  if (urls.includes("cdn.cookielaw.org") || urls.includes("onetrust")) add("analytics", "OneTrust", "Alta");
  if (urls.includes("consent.cookiebot.com")) add("analytics", "Cookiebot", "Alta");
  if (urls.includes("cdn.iubenda.com")) add("analytics", "Iubenda", "Alta");
  if (urls.includes("brevo.com") || urls.includes("sibforms.com") || urls.includes("sendinblue")) add("analytics", "Brevo", "Alta");
  if (urls.includes("cdn.livechatinc.com")) add("analytics", "LiveChat", "Alta");
  if (urls.includes("widget.manychat.com")) add("analytics", "ManyChat", "Alta");
  if (urls.includes("callbell.eu")) add("analytics", "Callbell", "Alta");
  if (urls.includes("static.cloudflareinsights.com")) add("analytics", "Cloudflare Web Analytics", "Alta");

  // ── 7. CDN ──────────────────────────────────────────────────────
  if (urls.includes("cdnjs.cloudflare.com")) add("cdn", "cdnjs", "Alta");
  if (urls.includes("cdn.jsdelivr.net")) add("cdn", "jsDelivr", "Alta");
  if (urls.includes("unpkg.com")) add("cdn", "unpkg", "Alta");
  if (Boolean(hdr["x-amz-cf-id"]) || urls.includes("cloudfront.net")) add("cdn", "Amazon CloudFront", "Alta");
  if (Boolean(hdr["x-fastly-request-id"]) || (hdr["x-served-by"] || "").toLowerCase().includes("cache-")) add("cdn", "Fastly", "Alta");
  if (urls.includes(".b-cdn.net") || serverHdr.includes("bunnycdn")) add("cdn", "BunnyCDN", "Alta");
  if (Boolean(hdr["x-sucuri-id"]) || serverHdr.includes("sucuri")) add("cdn", "Sucuri", "Alta");
  if (urls.includes("akamai") || serverHdr.includes("akamai")) add("cdn", "Akamai", "Alta");

  // ── 8. FONTS & ICONS ────────────────────────────────────────────
  if (urls.includes("fonts.googleapis.com") || urls.includes("fonts.gstatic.com")) add("fonts", "Google Fonts", "Alta");
  if (urls.includes("font-awesome") || urls.includes("fontawesome") || urls.includes("kit.fontawesome.com")) {
    add("fonts", "Font Awesome", "Alta", rxVer(/font-?awesome[\/.-]([\d.]+)/i, urls));
  }
  if (urls.includes("use.typekit.net")) add("fonts", "Adobe Fonts", "Alta");
  if (urls.includes("bootstrap-icons")) add("fonts", "Bootstrap Icons", "Alta");
  if (urls.includes("fonts.googleapis.com/icon") || urls.includes("material+icons") || urls.includes("material+symbols")) {
    add("fonts", "Material Icons", "Alta");
  }
  if (urls.includes("lucide")) add("fonts", "Lucide Icons", "Alta");

  // ── 9. SERVER & HOSTING (HTTP Headers + Infrastructure URLs) ────
  if (Boolean(hdr["cf-ray"]) || serverHdr.includes("cloudflare") || urls.includes("challenges.cloudflare.com")) {
    add("server", "Cloudflare", "Alta");
  }
  if (Boolean(hdr["x-vercel-id"]) || serverHdr.includes("vercel") || urls.includes("vercel-insights")) {
    add("server", "Vercel", "Alta");
  }
  if (Boolean(hdr["x-nf-request-id"]) || serverHdr.includes("netlify")) {
    add("server", "Netlify", "Alta");
  }
  if (serverHdr.includes("litespeed") || Boolean(hdr["x-litespeed-cache"])) {
    add("server", "LiteSpeed", "Alta");
  }
  if (serverHdr.includes("nginx")) add("server", "Nginx", "Alta", rxVer(/nginx\/([\d.]+)/i, serverHdr));
  if (serverHdr.includes("apache")) add("server", "Apache", "Alta", rxVer(/apache\/([\d.]+)/i, serverHdr));
  if (serverHdr.includes("caddy")) add("server", "Caddy", "Alta");
  if (serverHdr.includes("microsoft-iis")) add("server", "IIS", "Alta", rxVer(/iis\/([\d.]+)/i, serverHdr));
  if (serverHdr.includes("github.com") || sig.pageUrl.includes(".github.io")) add("server", "GitHub Pages", "Alta");
  if (Boolean(hdr["x-wp-engine"]) || Boolean(hdr["wpe-backend"])) add("server", "WP Engine", "Alta");
  if (serverHdr.includes("hcdn") || Boolean(hdr["x-hcdn-request-id"])) add("server", "Hostinger", "Alta");
  if (Boolean(hdr["x-kinsta-cache"])) add("server", "Kinsta", "Alta");
  if (Boolean(hdr["x-sg-cdn"]) || (hdr["x-proxy-cache"] || "").toLowerCase().includes("hit")) add("server", "SiteGround", "Media");
  if (Boolean(hdr["x-pantheon-styx-hostname"])) add("server", "Pantheon", "Alta");
  if (Boolean(hdr["x-render-origin-server"])) add("server", "Render", "Alta");
  if (Boolean(hdr["fly-request-id"])) add("server", "Fly.io", "Alta");
  if (Boolean(hdr["x-varnish"]) || (hdr["via"] || "").toLowerCase().includes("varnish")) add("server", "Varnish", "Alta");
  if (urls.includes("firebaseapp.com") || urls.includes("gstatic.com/firebasejs")) add("server", "Firebase", "Alta");
  if (urls.includes("amazonaws.com")) add("server", "AWS", "Alta");

  // ── 10. BACKEND / MISC ──────────────────────────────────────────
  if (poweredBy.includes("php") || isWP) {
    add("misc", "PHP", poweredBy.includes("php") ? "Alta" : "Media", rxVer(/php\/([\d.]+)/i, poweredBy));
  }
  if (poweredBy.includes("express")) add("misc", "Express", "Alta");
  if (poweredBy.includes("asp.net")) add("misc", "ASP.NET", "Alta");
  if (Boolean(hdr["x-laravel-session"]) || hasDom("laravelCsrf")) add("misc", "Laravel", "Media");
  if (altSvc.includes("h3=") || altSvc.includes("h3-")) add("misc", "HTTP/3", "Alta");
  if (hasDom("rssLink")) add("misc", "RSS", "Alta");
  if (hasDom("ogMeta")) add("misc", "Open Graph", "Alta");
  if (urls.includes("recaptcha") || hasGlobal("grecaptcha")) add("misc", "reCAPTCHA", "Alta");
  if (urls.includes("hcaptcha.com")) add("misc", "hCaptcha", "Alta");
  if (urls.includes("challenges.cloudflare.com/turnstile")) add("misc", "Cloudflare Turnstile", "Alta");
  if (hasDom("youtubeEmbed") || urls.includes("youtube.com/embed")) add("misc", "YouTube Embed", "Alta");
  if (hasDom("vimeoEmbed") || urls.includes("player.vimeo.com")) add("misc", "Vimeo", "Alta");
  if (hasDom("gmapsEmbed") || urls.includes("maps.googleapis.com")) add("misc", "Google Maps", "Alta");

  return cats;
}

export function flattenTechnologies(t: TechCategories): Array<{ name: string; version?: string; category: TechCategoryKey }> {
  const keys: TechCategoryKey[] = [
    "cms", "tema", "plugins", "frameworks", "libs", "ui", "analytics", "cdn", "fonts", "server", "misc",
  ];
  const out: Array<{ name: string; version?: string; category: TechCategoryKey }> = [];
  for (const k of keys) {
    for (const item of t[k] || []) {
      out.push({ name: item.name, version: item.version, category: k });
    }
  }
  return out;
}
