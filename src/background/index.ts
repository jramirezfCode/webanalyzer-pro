import { runMainProbe } from "../content/main-probe";
import { lookupHostingAndDomain } from "../shared/hosting";
import { countProblems } from "../shared/scoring";
import type { MainWorldProbeResult, PageData } from "../shared/types";

const IGNORED_PROTOCOLS = ["chrome:", "chrome-extension:", "about:", "edge:", "file:"];
const HEADER_KEYS = [
  "server",
  "x-powered-by",
  "cf-ray",
  "x-vercel-id",
  "x-nf-request-id",
  "x-shopify-stage",
  "x-litespeed-cache",
  "x-generator",
  "x-drupal-cache",
  "x-wp-engine",
  "wpe-backend",
  "x-amz-cf-id",
  "x-fastly-request-id",
  "x-served-by",
  "x-magento-vary",
  "x-ghost-cache-status",
  "x-hcdn-request-id",
  "x-laravel-session",
  "x-varnish",
  "via",
  "x-cache",
  "x-proxy-cache",
  "x-sucuri-id",
  "x-cdn",
  "x-wix-request-id",
  "x-github-request-id",
  "x-render-origin-server",
  "fly-request-id",
  "x-kinsta-cache",
  "x-sg-cdn",
  "x-pantheon-styx-hostname",
  "alt-svc",
  "strict-transport-security",
  "content-security-policy",
  "x-frame-options",
  "x-content-type-options",
  "referrer-policy",
  "permissions-policy",
  "cross-origin-opener-policy",
];
const HEADER_KEY_SET = new Set(HEADER_KEYS);

const tabResponseHeaders = new Map<number, { url: string; headers: Record<string, string> }>();
const urlResponseHeaders = new Map<string, Record<string, string>>();

// Capture raw, unfiltered HTTP response headers (immune to CORS Access-Control-Expose-Headers filtering)
chrome.webRequest?.onHeadersReceived?.addListener(
  (details) => {
    if (!details.responseHeaders) return;
    const out: Record<string, string> = {};
    for (const h of details.responseHeaders) {
      const k = h.name.toLowerCase();
      if (HEADER_KEY_SET.has(k) && h.value) {
        out[k] = h.value;
      }
    }
    if (details.type === "main_frame" && details.tabId >= 0) {
      tabResponseHeaders.set(details.tabId, { url: details.url, headers: out });
    }
    if (Object.keys(out).length > 0) {
      urlResponseHeaders.set(details.url, out);
      if (urlResponseHeaders.size > 120) {
        const firstKey = urlResponseHeaders.keys().next().value;
        if (firstKey) urlResponseHeaders.delete(firstKey);
      }
    }
  },
  { urls: ["<all_urls>"], types: ["main_frame", "xmlhttprequest", "other"] },
  ["responseHeaders"]
);

function isSupportedUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    return !IGNORED_PROTOCOLS.includes(u.protocol);
  } catch {
    return false;
  }
}

async function fetchResponseHeaders(tabId: number, url: string): Promise<Record<string, string>> {
  const fromTab = tabResponseHeaders.get(tabId);
  if (fromTab && fromTab.url === url && Object.keys(fromTab.headers).length > 0) {
    return fromTab.headers;
  }

  const readHeaders = (res: Response): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const k of HEADER_KEYS) {
      const val = res.headers.get(k);
      if (val) out[k] = val;
    }
    return out;
  };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5500);
  try {
    // GET triggers webRequest.onHeadersReceived with raw unfiltered headers
    const res = await fetch(url, {
      method: "GET",
      signal: ctrl.signal,
      credentials: "omit",
      redirect: "follow",
      cache: "no-store",
    });
    const fetchOut = readHeaders(res);
    const finalUrl = res.url || url;
    res.body?.cancel().catch(() => {});
    const rawOut = urlResponseHeaders.get(finalUrl) || urlResponseHeaders.get(url) || {};
    return { ...fetchOut, ...rawOut };
  } catch {
    return urlResponseHeaders.get(url) || {};
  } finally {
    clearTimeout(timer);
  }
}

async function probeMainWorld(tabId: number): Promise<Record<string, string | boolean>> {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: runMainProbe,
      world: "MAIN",
    });
    const first = results?.[0]?.result as MainWorldProbeResult | undefined;
    return first?.globals || {};
  } catch {
    return {};
  }
}

function setBadge(tabId: number, count: number): void {
  if (count > 0) {
    chrome.action.setBadgeText({ text: count > 99 ? "99+" : String(count), tabId });
    chrome.action.setBadgeBackgroundColor({ color: "#B91C1C", tabId });
  } else {
    chrome.action.setBadgeText({ text: "", tabId });
  }
}

async function analyzeAndCacheTab(
  tabId: number,
  tabUrl: string,
  includeHosting = false,
  forceRefresh = false
): Promise<{ success: boolean; data?: PageData; error?: string }> {
  if (!isSupportedUrl(tabUrl)) {
    chrome.action.setBadgeText({ text: "", tabId });
    return { success: false, error: "unsupported" };
  }

  try {
    const hostname = new URL(tabUrl).hostname;
    // Run MAIN-world probe, content script injection, HEAD headers, and (on demand) Hosting/RDAP lookup in parallel
    const [globals, headers, hosting] = await Promise.all([
      probeMainWorld(tabId),
      fetchResponseHeaders(tabId, tabUrl),
      includeHosting ? lookupHostingAndDomain(hostname, forceRefresh) : Promise.resolve(undefined),
      chrome.scripting.executeScript({
        target: { tabId },
        files: ["content.js"],
      }),
    ]);

    const res = (await chrome.tabs.sendMessage(tabId, {
      action: "analyze",
      globals,
      headers,
    })) as { success?: boolean; data?: PageData; error?: string } | undefined;

    if (!res?.success || !res.data) {
      chrome.action.setBadgeText({ text: "", tabId });
      return { success: false, error: res?.error || "analyze_failed" };
    }

    if (hosting) {
      res.data.hosting = hosting;
    }

    const count = countProblems(res.data);
    setBadge(tabId, count);

    await chrome.storage.session.set({
      [`wa_result_${tabId}`]: {
        url: tabUrl,
        data: res.data,
        count,
        ts: Date.now(),
      },
    });

    return { success: true, data: res.data };
  } catch (e) {
    chrome.action.setBadgeText({ text: "", tabId });
    return { success: false, error: e instanceof Error ? e.message : String(e) };
  }
}

interface StoredCapturePayload {
  hostname: string;
  format: "png" | "jpeg" | "webp";
  viewportWidth: number;
  viewportHeight: number;
  totalHeight: number;
  slices: Array<{ y: number; dataUrl: string }>;
}

const captureStore = new Map<string, StoredCapturePayload>();
const bgSleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function runFullPageCaptureInBackground(
  tabId: number,
  windowId: number,
  hostname: string,
  format: "png" | "jpeg" | "webp"
): Promise<void> {
  const exec = async <T, A extends unknown[]>(func: (...args: A) => T, args: A): Promise<T> => {
    const res = await chrome.scripting.executeScript({ target: { tabId }, func, args });
    return res?.[0]?.result as T;
  };

  // 1. Prepare page and find the REAL scrolling container (without rejecting body!)
  const metrics = await exec(
    () => {
      const w = window as unknown as Record<string, unknown>;
      const html = document.documentElement;
      const body = document.body;

      const origHtmlSB = html.style.scrollBehavior;
      const origBodySB = body?.style.scrollBehavior || "";
      html.style.setProperty("scroll-behavior", "auto", "important");
      if (body) body.style.setProperty("scroll-behavior", "auto", "important");

      // Test scroll on a specific element
      const testScrollEl = (el: HTMLElement | null): boolean => {
        if (!el) return false;
        const before = el.scrollTop;
        const probe = before === 0 ? 50 : 0;
        el.scrollTop = probe;
        const moved = el.scrollTop !== before;
        el.scrollTop = before;
        return moved;
      };

      // Test window.scrollTo
      const origWinY = window.scrollY;
      window.scrollTo(0, origWinY === 0 ? 50 : 0);
      const winMoved = window.scrollY !== origWinY;
      window.scrollTo(0, origWinY);

      let scroller: HTMLElement | null = null;
      if (!winMoved) {
        if (testScrollEl(document.scrollingElement as HTMLElement | null)) {
          scroller = document.scrollingElement as HTMLElement;
        } else if (testScrollEl(html)) {
          scroller = html;
        } else if (testScrollEl(body)) {
          scroller = body;
        } else {
          // Search DOM for largest inner scroll container
          let best: HTMLElement | null = null;
          let bestH = 0;
          const all = document.querySelectorAll<HTMLElement>("body *");
          for (let i = 0; i < Math.min(all.length, 1500); i++) {
            const el = all[i];
            if (el.scrollHeight > el.clientHeight + 40 && el.clientHeight > window.innerHeight * 0.4) {
              if (el.scrollHeight > bestH && testScrollEl(el)) {
                bestH = el.scrollHeight;
                best = el;
              }
            }
          }
          scroller = best;
        }
      }

      const origScrollY = scroller ? scroller.scrollTop : window.scrollY;
      w.__waBgCap = {
        scroller,
        origScrollY,
        origHtmlSB,
        origBodySB,
        hiddenFixed: [] as Array<{ el: HTMLElement; prev: string }>,
      };

      const docH = Math.max(
        html.scrollHeight,
        body?.scrollHeight || 0,
        html.offsetHeight,
        body?.offsetHeight || 0
      );
      return {
        scrollHeight: scroller ? scroller.scrollHeight : docH,
        viewportWidth: window.innerWidth,
        viewportHeight: scroller && scroller !== html && scroller !== body ? scroller.clientHeight : window.innerHeight,
      };
    },
    []
  );

  if (!metrics || !metrics.viewportHeight) return;

  const vh = metrics.viewportHeight;
  const maxCssH = Math.min(metrics.scrollHeight, 18000);
  const maxSteps = Math.max(1, Math.ceil(maxCssH / vh)) + 2;
  const slices: Array<{ y: number; dataUrl: string }> = [];

  try {
    let targetY = 0;
    for (let i = 0; i < maxSteps; i++) {
      const stepRes = await exec(
        (y: number, hideFixed: boolean) => {
          const w = window as unknown as Record<string, unknown>;
          const st = w.__waBgCap as {
            scroller: HTMLElement | null;
            hiddenFixed: Array<{ el: HTMLElement; prev: string }>;
          } | undefined;

          if (st) {
            if (hideFixed && st.hiddenFixed.length === 0) {
              const all = document.querySelectorAll<HTMLElement>("*");
              for (let k = 0; k < Math.min(all.length, 2500); k++) {
                const el = all[k];
                const pos = getComputedStyle(el).position;
                if (pos === "fixed" || pos === "sticky") {
                  st.hiddenFixed.push({ el, prev: el.style.visibility });
                  el.style.setProperty("visibility", "hidden", "important");
                }
              }
            }
            if (st.scroller) {
              st.scroller.scrollTop = y;
            } else {
              window.scrollTo(0, y);
              document.documentElement.scrollTop = y;
              if (document.body) document.body.scrollTop = y;
            }
          } else {
            window.scrollTo(0, y);
          }

          const actualY = st?.scroller
            ? st.scroller.scrollTop
            : window.scrollY || document.documentElement.scrollTop || document.body?.scrollTop || 0;
          const scrollHeight = st?.scroller
            ? st.scroller.scrollHeight
            : Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight || 0);
          return { actualY, scrollHeight };
        },
        [targetY, i > 0]
      );

      // Give the browser plenty of time to paint + stay under Chrome captureVisibleTab rate limit
      await bgSleep(i === 0 ? 350 : 620);

      const dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: "png" });
      const actualY = stepRes?.actualY ?? targetY;

      if (i > 0 && actualY <= slices[slices.length - 1].y + 2) {
        break;
      }
      slices.push({ y: actualY, dataUrl });

      const currentMaxH = Math.min(stepRes?.scrollHeight || maxCssH, 18000);
      if (actualY + vh >= currentMaxH - 2) {
        break;
      }
      targetY = actualY + vh;
    }
  } finally {
    await exec(
      () => {
        const w = window as unknown as Record<string, unknown>;
        const st = w.__waBgCap as {
          scroller: HTMLElement | null;
          origScrollY: number;
          origHtmlSB: string;
          origBodySB: string;
          hiddenFixed: Array<{ el: HTMLElement; prev: string }>;
        } | undefined;
        if (!st) return;
        for (const item of st.hiddenFixed) {
          item.el.style.visibility = item.prev;
        }
        document.documentElement.style.scrollBehavior = st.origHtmlSB;
        if (document.body) document.body.style.scrollBehavior = st.origBodySB;
        if (st.scroller) st.scroller.scrollTop = st.origScrollY;
        else window.scrollTo(0, st.origScrollY);
        delete w.__waBgCap;
      },
      []
    ).catch(() => {});
  }

  if (!slices.length) return;

  const id = `cap_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  captureStore.set(id, {
    hostname,
    format,
    viewportWidth: metrics.viewportWidth,
    viewportHeight: metrics.viewportHeight,
    totalHeight: metrics.scrollHeight,
    slices,
  });
  setTimeout(() => captureStore.delete(id), 5 * 60 * 1000);

  const url = chrome.runtime.getURL(`capture.html?id=${encodeURIComponent(id)}`);
  await chrome.tabs.create({ url, active: true });
}

// Allow Popup / Site Audit / Capture pages to trigger analysis, screenshots, or fetch headers
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const extPrefix = chrome.runtime.getURL("");
  if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(extPrefix)) {
    return false;
  }
  if (msg?.action === "analyzeTab" && typeof msg.tabId === "number" && typeof msg.url === "string") {
    analyzeAndCacheTab(msg.tabId, msg.url, true, Boolean(msg.forceRefresh)).then(sendResponse);
    return true;
  }
  if (msg?.action === "captureVisible") {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const winId = tabs[0]?.windowId;
      if (winId === undefined) {
        sendResponse({ success: false, error: "no_window" });
        return;
      }
      chrome.tabs.captureVisibleTab(winId, { format: "png" }, (dataUrl) => {
        if (chrome.runtime.lastError || !dataUrl) {
          sendResponse({
            success: false,
            error: chrome.runtime.lastError?.message || "capture_failed",
          });
          return;
        }
        sendResponse({ success: true, dataUrl });
      });
    });
    return true;
  }
  if (msg?.action === "startFullPageCapture" && typeof msg.tabId === "number") {
    chrome.tabs.get(msg.tabId, (tab) => {
      if (chrome.runtime.lastError || !tab?.id || tab.windowId === undefined) {
        sendResponse({ success: false });
        return;
      }
      sendResponse({ success: true });
      void runFullPageCaptureInBackground(
        tab.id,
        tab.windowId,
        String(msg.hostname || "page"),
        (msg.format as "png" | "jpeg" | "webp") || "png"
      );
    });
    return true;
  }
  if (msg?.action === "getCapturePayload" && typeof msg.id === "string") {
    const payload = captureStore.get(msg.id);
    sendResponse(payload ? { success: true, payload } : { success: false });
    return true;
  }
  if (msg?.action === "getRawHeaders" && typeof msg.url === "string") {
    if (!isSupportedUrl(msg.url)) {
      sendResponse({ success: false, headers: {} });
      return true;
    }
    fetchResponseHeaders(-1, msg.url).then((headers) => {
      sendResponse({ success: true, headers });
    });
    return true;
  }
  return false;
});

// Update badge when a page finishes loading
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === "complete" && tab.url && isSupportedUrl(tab.url)) {
    setTimeout(() => {
      void analyzeAndCacheTab(tabId, tab.url!);
    }, 900);
  }
});

// Update badge when switching active tab (uses cache if URL matches and < 30s old)
chrome.tabs.onActivated.addListener(({ tabId }) => {
  chrome.tabs.get(tabId, async (tab) => {
    if (chrome.runtime.lastError || !tab?.url) return;
    if (!isSupportedUrl(tab.url)) {
      chrome.action.setBadgeText({ text: "", tabId });
      return;
    }
    const key = `wa_result_${tabId}`;
    const stored = await chrome.storage.session.get(key);
    const cached = stored[key] as { url?: string; count?: number; ts?: number } | undefined;
    if (cached && cached.url === tab.url && cached.ts && Date.now() - cached.ts < 30000) {
      setBadge(tabId, cached.count || 0);
    } else {
      void analyzeAndCacheTab(tabId, tab.url);
    }
  });
});

chrome.tabs.onRemoved.addListener((tabId) => {
  tabResponseHeaders.delete(tabId);
  chrome.storage.session.remove(`wa_result_${tabId}`);
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]?.id && tabs[0].url) void analyzeAndCacheTab(tabs[0].id, tabs[0].url);
  });
});
