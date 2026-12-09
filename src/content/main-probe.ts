import type { MainWorldProbeResult } from "../shared/types";

/**
 * Self-contained function executed in chrome.scripting world: "MAIN"
 * via `chrome.scripting.executeScript({ world: "MAIN", func: runMainProbe })`.
 * Must not reference outer module closures.
 */
export function runMainProbe(): MainWorldProbeResult {
  const w = window as unknown as Record<string, unknown>;
  const globals: Record<string, string | boolean> = {};

  const check = (key: string, fn: () => string | boolean | undefined) => {
    try {
      const val = fn();
      if (val) globals[key] = val;
    } catch {
      // ignore inaccessible getters
    }
  };

  // CMS & Platforms
  check("wp", () => Boolean(w.wp));
  check("Shopify", () => Boolean(w.Shopify));
  check("wixBiSession", () => Boolean(w.wixBiSession || w.wixPerformanceMeasurements));
  check("Webflow", () => Boolean(w.Webflow));
  check("Static", () =>
    Boolean(w.Static && (w.Static as Record<string, unknown>).SQUARESPACE_CONTEXT)
  );
  check("Drupal", () => Boolean(w.Drupal));
  check("Joomla", () => Boolean(w.Joomla));
  check("prestashop", () => Boolean(w.prestashop));
  check("Mage", () => Boolean(w.Mage));
  check("wc_add_to_cart_params", () => Boolean(w.wc_add_to_cart_params || w.woocommerce_params));
  check("elementorFrontend", () => Boolean(w.elementorFrontend));
  check("VTEX", () => Boolean(w.vtex || w.vtexjs));
  check("LS", () => Boolean(w.LS));

  // Frameworks
  check("__NEXT_DATA__", () => {
    const next = w.next as { version?: string } | undefined;
    if (typeof next?.version === "string" && next.version) return next.version;
    return Boolean(w.__NEXT_DATA__);
  });
  check("__NUXT__", () => Boolean(w.__NUXT__ || w.$nuxt));
  check("___gatsby", () => Boolean(w.___gatsby));
  check("__remixContext", () => Boolean(w.__remixContext));
  check("__sveltekit", () => {
    for (const k of Object.keys(w)) {
      if (k.startsWith("__sveltekit_")) return true;
    }
    return false;
  });
  check("React", () => {
    const r = w.React as { version?: string } | undefined;
    return r?.version || Boolean(r);
  });
  check("__REACT_DEVTOOLS_GLOBAL_HOOK__", () => {
    const hook = w.__REACT_DEVTOOLS_GLOBAL_HOOK__ as
      | { renderers?: Map<unknown, { version?: string }> }
      | undefined;
    if (!hook?.renderers || hook.renderers.size === 0) return false;
    for (const renderer of hook.renderers.values()) {
      if (renderer?.version) return renderer.version;
    }
    return true;
  });
  check("Vue", () => {
    const v = w.Vue as { version?: string } | undefined;
    return v?.version || Boolean(v);
  });
  check("__VUE__", () => Boolean(w.__VUE__));
  check("ng", () => Boolean(w.ng || w.getAllAngularRootElements));
  check("angular", () => {
    const a = w.angular as { version?: { full?: string } } | undefined;
    return a?.version?.full || Boolean(a);
  });
  check("Alpine", () => {
    const a = w.Alpine as { version?: string } | undefined;
    return a?.version || Boolean(a);
  });
  check("htmx", () => Boolean(w.htmx));
  check("Livewire", () => Boolean(w.Livewire));

  // Libraries & UI
  check("jQuery", () => {
    const jq = w.jQuery as { fn?: { jquery?: string } } | undefined;
    return jq?.fn?.jquery || Boolean(jq);
  });
  check("bootstrap", () => Boolean(w.bootstrap));
  check("Swiper", () => Boolean(w.Swiper));
  check("gsap", () => {
    const gs = w.gsap as { version?: string } | undefined;
    return gs?.version || Boolean(gs);
  });
  check("THREE", () => {
    const t = w.THREE as { REVISION?: string } | undefined;
    return t?.REVISION || Boolean(t);
  });
  check("d3", () => {
    const d3 = w.d3 as { version?: string } | undefined;
    return d3?.version || Boolean(d3);
  });
  check("Chart", () => Boolean(w.Chart));
  check("lottie", () => Boolean(w.lottie || w.bodymovin));
  check("lodash", () => {
    const u = w._ as { VERSION?: string; cloneDeep?: unknown } | undefined;
    return u?.cloneDeep ? u.VERSION || true : false;
  });
  check("axios", () => Boolean(w.axios));
  check("Quill", () => Boolean(w.Quill));
  check("tinymce", () => Boolean(w.tinymce));
  check("moment", () => Boolean(w.moment));

  // Analytics, Chat & Payments
  check("gtag", () => Boolean(w.gtag));
  check("google_tag_manager", () => Boolean(w.google_tag_manager));
  check("fbq", () => Boolean(w.fbq));
  check("ttq", () => Boolean(w.ttq));
  check("clarity", () => Boolean(w.clarity));
  check("hj", () => Boolean(w.hj));
  check("posthog", () => Boolean(w.posthog));
  check("plausible", () => Boolean(w.plausible));
  check("Sentry", () => Boolean(w.Sentry || w.__SENTRY__));
  check("Intercom", () => Boolean(w.Intercom));
  check("$crisp", () => Boolean(w.$crisp));
  check("Tawk_API", () => Boolean(w.Tawk_API));
  check("zE", () => Boolean(w.zE));
  check("_hsq", () => Boolean(w._hsq));
  check("_learnq", () => Boolean(w._learnq));
  check("mixpanel", () => Boolean(w.mixpanel));
  check("analytics", () => {
    const a = w.analytics as { identify?: unknown } | undefined;
    return Boolean(a && typeof a.identify === "function");
  });
  check("amplitude", () => Boolean(w.amplitude));
  check("Stripe", () => Boolean(w.Stripe));
  check("MercadoPago", () => Boolean(w.MercadoPago));
  check("grecaptcha", () => Boolean(w.grecaptcha));

  return { globals };
}
