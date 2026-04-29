// WebAnalyzer Pro — results.js
// Site audit: discovers all pages of a site (sitemap-first, link-crawl fallback)
// and audits SEO meta tags / H1 / canonical / schema / images on each.

// ============================================================
// State + constants
// ============================================================

const state = {
  startUrl: '',
  origin: '',
  hostname: '',
  cancelled: false,
  results: [],
  homepageTech: null,
  totalUrls: 0,
  recentFeed: [],
  currentFilter: 'all',
  currentSort: { col: 'score', dir: 'asc' },
  searchTerm: '',
  activeIssueKey: null,
  aggregate: null,
};

const CONFIG = {
  fetchTimeout: 15000,
  maxSitemapDepth: 4,
  recentFeedSize: 8,
  delayBetweenRequests: 120,
};

const ASSET_RE = /\.(jpg|jpeg|png|gif|webp|svg|css|js|pdf|zip|mp4|mp3|mov|avi|woff2?|ttf|eot|ico|xml|json|txt|webmanifest)(\?|$)/i;
const SKIP_PATH_RE = /\/(wp-admin|wp-json|wp-login|wp-content\/uploads|wp-includes|feed|trackback|xmlrpc\.php|cart|checkout|my-account|cdn-cgi)(\/|$|\?)/i;

// ============================================================
// Init
// ============================================================

document.addEventListener('DOMContentLoaded', init);

function init() {
  const params = new URLSearchParams(location.search);
  state.startUrl = params.get('url') || '';

  if (!state.startUrl) {
    showError('No se recibio una URL para auditar. Abre la extension en una pestana con un sitio web.');
    return;
  }

  try {
    const u = new URL(state.startUrl);
    if (!['http:','https:'].includes(u.protocol)) {
      showError('Solo se pueden auditar sitios web (http/https).');
      return;
    }
    state.origin = u.origin;
    state.hostname = u.hostname;
    document.getElementById('hdr-domain').textContent = u.hostname;
    document.title = 'Site Audit — ' + u.hostname;
  } catch (e) {
    showError('La URL no es valida: ' + state.startUrl);
    return;
  }

  // Wire up controls
  document.getElementById('btn-dark').addEventListener('click', toggleDark);
  document.getElementById('btn-start').addEventListener('click', startAudit);
  document.getElementById('btn-cancel').addEventListener('click', cancelAudit);
  document.getElementById('btn-csv').addEventListener('click', exportCSV);
  document.getElementById('btn-print').addEventListener('click', () => window.print());

  document.getElementById('max-pages').addEventListener('input', (e) => {
    document.getElementById('max-pages-val').textContent = e.target.value;
  });
  document.getElementById('concurrency').addEventListener('input', (e) => {
    document.getElementById('concur-val').textContent = e.target.value;
  });
  document.getElementById('tbl-search').addEventListener('input', (e) => {
    state.searchTerm = e.target.value.trim().toLowerCase();
    state.activeIssueKey = null;
    renderTable();
  });
  document.querySelectorAll('.tbl-filter').forEach(b => {
    b.addEventListener('click', () => {
      document.querySelectorAll('.tbl-filter').forEach(x => x.classList.remove('on'));
      b.classList.add('on');
      state.currentFilter = b.getAttribute('data-filter');
      state.activeIssueKey = null;
      renderTable();
    });
  });
  document.querySelectorAll('th[data-sort]').forEach(th => {
    th.addEventListener('click', () => {
      const col = th.getAttribute('data-sort');
      if (state.currentSort.col === col) {
        state.currentSort.dir = state.currentSort.dir === 'asc' ? 'desc' : 'asc';
      } else {
        state.currentSort.col = col;
        state.currentSort.dir = 'asc';
      }
      renderTable();
    });
  });

  document.querySelector('.tbl-filter[data-filter="all"]').classList.add('on');
}

function showStep(id) {
  document.querySelectorAll('.step').forEach(s => s.classList.remove('on'));
  const el = document.getElementById('step-' + id);
  if (el) el.classList.add('on');
}

function showError(msg) {
  document.getElementById('err-msg').textContent = msg;
  showStep('error');
}

function toggleDark() {
  const html = document.documentElement;
  const dark = html.getAttribute('data-theme') === 'dark';
  html.setAttribute('data-theme', dark ? 'light' : 'dark');
  document.getElementById('dark_label').textContent = dark ? 'Oscuro' : 'Claro';
  document.getElementById('dark_icon').innerHTML = dark
    ? '<path stroke-linecap="round" stroke-linejoin="round" d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/>'
    : '<circle cx="12" cy="12" r="5"/><path stroke-linecap="round" d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>';
}

// ============================================================
// Audit orchestration
// ============================================================

async function startAudit() {
  const maxPages = parseInt(document.getElementById('max-pages').value, 10);
  const concurrency = parseInt(document.getElementById('concurrency').value, 10);
  const forceCrawl = document.getElementById('force-crawl').checked;

  state.cancelled = false;
  state.results = [];
  state.recentFeed = [];

  showStep('progress');
  setProgress({ stage: 'Preparando', title: 'Analizando homepage...', current: state.startUrl });
  document.getElementById('prog-bar').style.width = '0%';
  document.getElementById('prog-feed').innerHTML = '';
  document.getElementById('prog-meta-l').textContent = '0 procesadas';
  document.getElementById('prog-meta-r').textContent = 'de —';

  // Step 1: Tech detection on homepage (single deep look)
  state.homepageTech = await analyzeHomepageTech(state.startUrl);
  if (state.cancelled) return;

  // Step 2: Discover URLs
  let urls = [];
  if (!forceCrawl) {
    setProgress({ stage: 'Descubriendo URLs', title: 'Buscando sitemap.xml...', current: state.origin + '/sitemap.xml' });
    urls = await trySitemap(state.origin) || [];
  }
  if (state.cancelled) return;

  if (!urls.length) {
    setProgress({ stage: 'Descubriendo URLs', title: forceCrawl ? 'Recorriendo links internos...' : 'Sin sitemap. Recorriendo links internos...', current: state.startUrl });
    urls = await linkCrawl(state.startUrl, maxPages * 2);
  }
  if (state.cancelled) return;

  if (!urls.includes(state.startUrl)) urls.unshift(state.startUrl);

  // Normalize, dedupe, filter, limit
  const seen = new Set();
  urls = urls
    .map(u => { try { return new URL(u, state.startUrl).href; } catch { return null; } })
    .filter(Boolean)
    .map(normalizeUrl)
    .filter(u => isValidCrawlUrl(u, state.origin))
    .filter(u => { if (seen.has(u)) return false; seen.add(u); return true; })
    .slice(0, maxPages);

  if (!urls.length) {
    showError('No se encontraron paginas validas para auditar en este sitio. Puede ser un sitio muy chico o que bloquee crawlers.');
    return;
  }

  state.totalUrls = urls.length;

  // Step 3: Crawl with concurrency
  setProgress({
    stage: 'Auditando paginas',
    title: `Analizando ${urls.length} paginas en ${state.hostname}...`,
    current: ''
  });
  document.getElementById('prog-meta-r').textContent = 'de ' + urls.length;
  await crawlConcurrent(urls, concurrency);

  if (state.cancelled && state.results.length === 0) {
    showStep('config');
    return;
  }

  finalize();
}

function cancelAudit() {
  state.cancelled = true;
  if (state.results.length > 0) {
    finalize();
  } else {
    showStep('config');
  }
}

async function crawlConcurrent(urls, concurrency) {
  let i = 0;
  const total = urls.length;
  const workers = [];

  for (let w = 0; w < concurrency; w++) {
    workers.push((async () => {
      while (i < total && !state.cancelled) {
        const idx = i++;
        const url = urls[idx];
        const result = await analyzePage(url);
        state.results.push(result);
        addFeedItem(result);
        updateProgress(state.results.length, total, url);
        if (CONFIG.delayBetweenRequests) await sleep(CONFIG.delayBetweenRequests);
      }
    })());
  }
  await Promise.all(workers);
}

function setProgress({ stage, title, current }) {
  if (stage !== undefined) document.getElementById('prog-stage').textContent = stage;
  if (title !== undefined) document.getElementById('prog-title').textContent = title;
  if (current !== undefined) document.getElementById('prog-current').textContent = current || '—';
}

function updateProgress(done, total, currentUrl) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  document.getElementById('prog-bar').style.width = pct + '%';
  document.getElementById('prog-meta-l').textContent = done + ' procesadas';
  document.getElementById('prog-meta-r').textContent = 'de ' + total + ' (' + pct + '%)';
  document.getElementById('prog-current').textContent = currentUrl || '—';
}

function addFeedItem(result) {
  state.recentFeed.unshift(result);
  if (state.recentFeed.length > CONFIG.recentFeedSize) state.recentFeed.pop();
  renderFeed();
}

function renderFeed() {
  const html = state.recentFeed.map(r => {
    const ok = r.success && r.status >= 200 && r.status < 400;
    const statusCls = !r.success ? 'st-err' : (r.status >= 200 && r.status < 300 ? 'st-200' : r.status < 400 ? 'st-3xx' : 'st-4xx');
    const iconBg = ok ? 'var(--green-bg)' : 'var(--red-bg)';
    const iconFc = ok ? 'var(--green)' : 'var(--red)';
    return `<div class="prog-feed-item">
      <div class="prog-feed-icon" style="background:${iconBg};color:${iconFc}">${ok ? '✓' : '✗'}</div>
      <div class="prog-feed-url">${escHtml(stripOrigin(r.url))}</div>
      <div class="prog-feed-status cell-status ${statusCls}">${r.status || 'ERR'}</div>
    </div>`;
  }).join('');
  document.getElementById('prog-feed').innerHTML = html;
}

function stripOrigin(url) {
  try { const u = new URL(url); return (u.pathname || '/') + (u.search || ''); }
  catch { return url; }
}

// ============================================================
// URL discovery — sitemap
// ============================================================

async function trySitemap(origin) {
  const candidates = [
    `${origin}/sitemap.xml`,
    `${origin}/sitemap_index.xml`,
    `${origin}/sitemap-index.xml`,
    `${origin}/wp-sitemap.xml`,
    `${origin}/sitemap1.xml`,
    `${origin}/sitemap/sitemap.xml`,
  ];

  // Read robots.txt for Sitemap: directive
  try {
    const robotsRes = await timedFetch(`${origin}/robots.txt`);
    if (robotsRes && robotsRes.ok) {
      const text = await robotsRes.text();
      const matches = [...text.matchAll(/^\s*Sitemap:\s*(\S+)/gmi)];
      matches.forEach(m => candidates.unshift(m[1].trim()));
    }
  } catch {}

  const tried = new Set();
  for (const candidate of candidates) {
    if (tried.has(candidate)) continue;
    tried.add(candidate);
    if (state.cancelled) return null;
    try {
      const res = await timedFetch(candidate);
      if (!res || !res.ok) continue;
      const text = await res.text();
      if (!text.includes('<') || !text.toLowerCase().includes('loc')) continue;
      const urls = await parseSitemap(text, 0);
      if (urls.length) return urls;
    } catch {}
  }
  return null;
}

async function parseSitemap(xml, depth) {
  if (depth > CONFIG.maxSitemapDepth) return [];

  // Sitemap index has <sitemap>...</sitemap>
  const sitemapTags = xml.match(/<sitemap[\s>][\s\S]*?<\/sitemap>/gi) || [];
  if (sitemapTags.length > 0) {
    const allUrls = [];
    for (const tag of sitemapTags) {
      if (state.cancelled) break;
      const locMatch = tag.match(/<loc>([\s\S]*?)<\/loc>/i);
      if (!locMatch) continue;
      const subUrl = decodeXmlEntities(locMatch[1].trim());
      try {
        setProgress({ current: 'Sub-sitemap: ' + subUrl });
        const subRes = await timedFetch(subUrl);
        if (!subRes || !subRes.ok) continue;
        const subText = await subRes.text();
        const subUrls = await parseSitemap(subText, depth + 1);
        allUrls.push(...subUrls);
        if (allUrls.length > 5000) break;
      } catch {}
    }
    return allUrls;
  }

  // Regular sitemap with <url><loc>
  const urlTags = xml.match(/<url[\s>][\s\S]*?<\/url>/gi) || [];
  return urlTags.map(tag => {
    const m = tag.match(/<loc>([\s\S]*?)<\/loc>/i);
    return m ? decodeXmlEntities(m[1].trim()) : null;
  }).filter(Boolean);
}

function decodeXmlEntities(s) {
  return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}

// ============================================================
// URL discovery — link crawl (BFS, same origin)
// ============================================================

async function linkCrawl(startUrl, maxFound) {
  const visited = new Set([normalizeUrl(startUrl)]);
  const queue = [startUrl];
  const found = [startUrl];
  const maxDiscoveryFetches = Math.min(80, Math.max(20, Math.floor(maxFound / 2)));
  let discoveryFetches = 0;

  while (queue.length > 0 && found.length < maxFound && discoveryFetches < maxDiscoveryFetches) {
    if (state.cancelled) break;
    const batch = queue.splice(0, 4);
    setProgress({ title: `Recorriendo links... ${found.length} URLs encontradas`, current: '' });

    await Promise.all(batch.map(async (url) => {
      if (state.cancelled) return;
      discoveryFetches++;
      try {
        const res = await timedFetch(url);
        if (!res || !res.ok) return;
        const html = await res.text();
        const links = extractLinks(html, url, state.origin);
        for (const link of links) {
          const norm = normalizeUrl(link);
          if (!visited.has(norm) && found.length < maxFound) {
            visited.add(norm);
            found.push(link);
            queue.push(link);
          }
        }
      } catch {}
    }));
  }
  return found;
}

function extractLinks(html, baseUrl, origin) {
  const links = new Set();
  const re = /<a\s[^>]*href=["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const href = m[1];
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) continue;
    try {
      const abs = new URL(href, baseUrl).href.split('#')[0];
      if (!abs.startsWith(origin)) continue;
      if (!isValidCrawlUrl(abs, origin)) continue;
      links.add(abs);
    } catch {}
  }
  return [...links];
}

function isValidCrawlUrl(url, origin) {
  try {
    const u = new URL(url);
    if (u.origin !== origin) return false;
    if (ASSET_RE.test(u.pathname)) return false;
    if (SKIP_PATH_RE.test(u.pathname)) return false;
    return true;
  } catch { return false; }
}

function normalizeUrl(url) {
  try {
    const u = new URL(url);
    u.hash = '';
    let path = u.pathname || '/';
    if (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
    return u.origin + path + (u.search || '');
  } catch { return url; }
}

// ============================================================
// Page analysis
// ============================================================

async function analyzePage(url) {
  try {
    const res = await timedFetch(url);
    if (!res) return { url, status: 0, success: false, error: 'Timeout o sin red' };
    const status = res.status;
    if (!res.ok) return { url, status, success: false, error: `HTTP ${status}`, ...emptyPageData() };
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('html') && ct) {
      return { url, status, success: false, error: `Tipo no-HTML (${ct.split(';')[0]})`, ...emptyPageData() };
    }
    const html = await res.text();
    const data = extractFromHtml(html, url);
    return { url, status, success: true, ...data };
  } catch (e) {
    return { url, status: 0, success: false, error: e.message || 'Error', ...emptyPageData() };
  }
}

function extractFromHtml(html, url) {
  let doc;
  try {
    doc = new DOMParser().parseFromString(html, 'text/html');
  } catch (e) {
    return emptyPageData();
  }

  const getMeta = (name) => {
    const el = doc.querySelector(`meta[name="${name}"]`) || doc.querySelector(`meta[property="${name}"]`);
    return el ? (el.getAttribute('content') || '').trim() : '';
  };

  const title = doc.querySelector('title')?.textContent?.trim() || '';
  const desc = getMeta('description');
  const canonical = doc.querySelector('link[rel="canonical"]')?.getAttribute('href') || '';
  const robots = getMeta('robots');
  const h1Elements = [...doc.querySelectorAll('h1')];
  const h1s = h1Elements.map(e => (e.textContent || '').trim()).filter(Boolean);
  const h2count = doc.querySelectorAll('h2').length;
  const h3count = doc.querySelectorAll('h3').length;

  const og_title = getMeta('og:title');
  const og_desc = getMeta('og:description');
  const og_image = getMeta('og:image');
  const og_url = getMeta('og:url');
  const tw_card = getMeta('twitter:card');
  const tw_title = getMeta('twitter:title');
  const tw_desc = getMeta('twitter:description');

  const schemaScripts = [...doc.querySelectorAll('script[type="application/ld+json"]')];
  const schemaTypes = new Set();
  schemaScripts.forEach(s => {
    try {
      const data = JSON.parse(s.textContent);
      collectSchemaTypes(data, schemaTypes);
    } catch {}
  });
  const schemaArr = [...schemaTypes];

  const imgs = [...doc.querySelectorAll('img')];
  const imgTotal = imgs.length;
  const imgSinAlt = imgs.filter(i => !i.getAttribute('alt')).length;

  const bodyText = doc.body ? doc.body.textContent : '';
  const wordCount = bodyText.trim().split(/\s+/).filter(w => w.length > 2).length;

  const indexable = !robots || !robots.toLowerCase().includes('noindex');
  const isHttps = url.startsWith('https://');

  const data = {
    title, desc, canonical, robots,
    h1s, h1Count: h1s.length, firstH1: h1s[0] || '',
    h2count, h3count,
    og_title, og_desc, og_image, og_url,
    tw_card, tw_title, tw_desc,
    schemaTypes: schemaArr, schemaCount: schemaArr.length,
    imgTotal, imgSinAlt,
    wordCount,
    indexable, isHttps,
    titleLen: title.length, descLen: desc.length,
  };
  data.score = calculateScore(data);
  return data;
}

function emptyPageData() {
  return {
    title: '', desc: '', canonical: '', robots: '',
    h1s: [], h1Count: 0, firstH1: '',
    h2count: 0, h3count: 0,
    og_title: '', og_desc: '', og_image: '', og_url: '',
    tw_card: '', tw_title: '', tw_desc: '',
    schemaTypes: [], schemaCount: 0,
    imgTotal: 0, imgSinAlt: 0,
    wordCount: 0, indexable: true, isHttps: false,
    titleLen: 0, descLen: 0, score: 0
  };
}

function collectSchemaTypes(data, out) {
  if (!data) return;
  if (Array.isArray(data)) { data.forEach(d => collectSchemaTypes(d, out)); return; }
  if (typeof data !== 'object') return;
  const t = data['@type'];
  if (t) {
    if (Array.isArray(t)) t.forEach(x => out.add(String(x)));
    else out.add(String(t));
  }
  if (data['@graph']) collectSchemaTypes(data['@graph'], out);
}

function calculateScore(d) {
  let s = 0;
  if (d.title && d.titleLen >= 30 && d.titleLen <= 65) s += 18;
  else if (d.title) s += 9;
  if (d.desc && d.descLen >= 80 && d.descLen <= 165) s += 15;
  else if (d.desc) s += 7;
  if (d.h1Count === 1) s += 12;
  else if (d.h1Count > 0) s += 6;
  if (d.canonical) s += 8;
  if (d.indexable) s += 5;
  if (d.og_title) s += 5;
  if (d.og_desc) s += 4;
  if (d.og_image) s += 5;
  if (d.og_url) s += 2;
  if (d.tw_card) s += 4;
  if (d.tw_title) s += 3;
  if (d.tw_desc) s += 3;
  if (d.schemaCount > 0) s += 12;
  if (d.isHttps) s += 4;
  return Math.min(100, s);
}

// ============================================================
// Homepage tech detection (one-time)
// ============================================================

async function analyzeHomepageTech(url) {
  try {
    const res = await timedFetch(url);
    if (!res || !res.ok) return [];
    const html = await res.text();
    return detectTech(html);
  } catch { return []; }
}

function detectTech(rawHtml) {
  const h = rawHtml.toLowerCase();
  let doc;
  try { doc = new DOMParser().parseFromString(rawHtml, 'text/html'); } catch { doc = null; }

  const stylesheets = doc ? [...doc.querySelectorAll('link[rel="stylesheet"]')].map(l => l.getAttribute('href') || '') : [];
  const scripts = doc ? [...doc.querySelectorAll('script[src]')].map(s => s.getAttribute('src') || '') : [];
  const allSrc = (stylesheets.join(' ') + ' ' + scripts.join(' ')).toLowerCase();
  const generator = doc ? (doc.querySelector('meta[name="generator"]')?.getAttribute('content') || '') : '';

  const found = [];
  const seen = new Set();
  const add = (name, color) => { if (!seen.has(name)) { seen.add(name); found.push({ name, color }); } };

  const isWP = h.includes('wp-content') || h.includes('wp-includes') || /wordpress/i.test(generator);

  // CMS / E-commerce
  if (isWP) add('WordPress', '#2563EB');
  if (h.includes('shopify')) add('Shopify', '#2563EB');
  if (h.includes('wix.com') || h.includes('wixstatic')) add('Wix', '#2563EB');
  if (h.includes('squarespace')) add('Squarespace', '#2563EB');
  if (h.includes('webflow')) add('Webflow', '#2563EB');
  if (h.includes('drupal')) add('Drupal', '#2563EB');
  if (h.includes('woocommerce')) add('WooCommerce', '#2563EB');
  if (h.includes('next/static') || h.includes('__next') || h.includes('_next/')) add('Next.js', '#2563EB');
  if (h.includes('nuxt') || h.includes('__nuxt')) add('Nuxt.js', '#2563EB');
  if (h.includes('prestashop')) add('PrestaShop', '#2563EB');
  if (h.includes('magento')) add('Magento', '#2563EB');

  // WordPress theme
  if (isWP) {
    const themeMatch = rawHtml.match(/\/wp-content\/themes\/([^\/'"]+)/i);
    if (themeMatch) {
      const tn = themeMatch[1].toLowerCase();
      const themes = [
        ['hello-elementor','Hello Elementor'], ['hello_elementor','Hello Elementor'],
        ['astra','Astra'], ['generatepress','GeneratePress'], ['oceanwp','OceanWP'],
        ['flatsome','Flatsome'], ['neve','Neve'], ['kadence','Kadence'], ['divi','Divi']
      ];
      let matched = false;
      for (const [key, name] of themes) {
        if (tn.includes(key)) { add(name, '#7C3AED'); matched = true; break; }
      }
      if (!matched) {
        const cleanName = tn.replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
        add('Tema: ' + cleanName, '#7C3AED');
      }
    }
  }

  // Plugins WP
  if (isWP) {
    if (h.includes('elementor')) add('Elementor', '#9333EA');
    if (h.includes('yoast') || h.includes('wpseo')) add('Yoast SEO', '#9333EA');
    if (h.includes('rank-math') || h.includes('rankmath')) add('Rank Math', '#9333EA');
    if (h.includes('wpforms')) add('WPForms', '#9333EA');
    if (h.includes('contact-form-7') || h.includes('wpcf7')) add('Contact Form 7', '#9333EA');
    if (h.includes('wp-rocket')) add('WP Rocket', '#9333EA');
    if (h.includes('joinchat') || h.includes('join-chat')) add('Joinchat', '#9333EA');
    if (h.includes('cookieyes')) add('CookieYes', '#9333EA');
    if (h.includes('cookiebot')) add('Cookiebot', '#9333EA');
    if (h.includes('moove-gdpr') || h.includes('moove_gdpr')) add('Moove GDPR', '#9333EA');
    if (h.includes('elementskit')) add('ElementsKit', '#9333EA');
    if (h.includes('wpml')) add('WPML', '#9333EA');
    if (h.includes('wordfence')) add('Wordfence', '#9333EA');
    if (h.includes('akismet')) add('Akismet', '#9333EA');
  }

  // Frameworks
  if (!isWP && (allSrc.includes('react') || h.includes('reactdom'))) add('React', '#0891B2');
  if (h.includes('vue.js') || h.includes('data-v-')) add('Vue.js', '#0891B2');
  if (h.includes('ng-version') || allSrc.includes('angular')) add('Angular', '#0891B2');

  // Libs / UI
  if (allSrc.includes('jquery')) add('jQuery', '#0D9488');
  if (h.includes('swiper')) add('Swiper', '#0D9488');
  if (h.includes('gsap') || h.includes('greensock')) add('GSAP', '#0D9488');
  if (h.includes('bootstrap')) add('Bootstrap', '#059669');
  if (h.includes('tailwind')) add('Tailwind CSS', '#059669');

  // Analytics / Marketing
  if (h.includes('google-analytics') || h.includes('gtag(') || h.includes('analytics.js')) add('Google Analytics', '#16A34A');
  if (h.includes('googletagmanager') || h.includes('gtm.js')) add('Google Tag Manager', '#16A34A');
  if (h.includes('hotjar')) add('Hotjar', '#16A34A');
  if (h.includes('fbq(') || h.includes('fbevents.js')) add('Facebook Pixel', '#16A34A');
  if (h.includes('clarity.ms')) add('Microsoft Clarity', '#16A34A');
  if (h.includes('tiktok') && (h.includes('pixel') || h.includes('ttq'))) add('TikTok Pixel', '#16A34A');
  if (h.includes('crisp.chat')) add('Crisp Chat', '#16A34A');
  if (h.includes('intercom')) add('Intercom', '#16A34A');
  if (h.includes('tawk.to')) add('Tawk.to', '#16A34A');
  if (h.includes('joinchat') || h.includes('wa.me')) add('WhatsApp / Joinchat', '#16A34A');
  if (h.includes('mailchimp')) add('Mailchimp', '#16A34A');
  if (h.includes('hubspot')) add('HubSpot', '#16A34A');
  if (h.includes('klaviyo')) add('Klaviyo', '#16A34A');

  // LATAM payments
  if (h.includes('mercadopago') || h.includes('mercado-pago')) add('Mercado Pago', '#16A34A');
  if (h.includes('culqi')) add('Culqi', '#16A34A');
  if (h.includes('niubiz') || h.includes('vnforapps')) add('Niubiz', '#16A34A');

  // Server / Hosting
  if (h.includes('cloudflare')) add('Cloudflare', '#DC2626');
  if (h.includes('netlify')) add('Netlify', '#DC2626');
  if (h.includes('vercel.app') || h.includes('_vercel')) add('Vercel', '#DC2626');
  if (h.includes('hostinger')) add('Hostinger', '#DC2626');
  if (h.includes('litespeed')) add('LiteSpeed', '#DC2626');
  if (h.includes('wp-engine')) add('WP Engine', '#DC2626');

  // CDN / Fonts
  if (h.includes('fonts.googleapis.com') || h.includes('fonts.gstatic.com')) add('Google Fonts', '#EA580C');
  if (h.includes('font-awesome') || h.includes('fontawesome')) add('Font Awesome', '#EA580C');
  if (h.includes('cdnjs.cloudflare')) add('cdnjs', '#CA8A04');
  if (h.includes('jsdelivr')) add('jsDelivr', '#CA8A04');

  return found;
}

// ============================================================
// Aggregation
// ============================================================

function aggregate(results) {
  const success = results.filter(r => r.success);
  const failed = results.filter(r => !r.success);

  const issueDefs = [
    { key: 'title-missing', label: 'Sin etiqueta title', sev: 'err',
      filter: r => r.success && !r.title },
    { key: 'title-too-short', label: 'Title menor a 30 caracteres', sev: 'warn',
      filter: r => r.success && r.title && r.titleLen < 30 },
    { key: 'title-too-long', label: 'Title mayor a 65 caracteres', sev: 'warn',
      filter: r => r.success && r.titleLen > 65 },
    { key: 'desc-missing', label: 'Sin meta description', sev: 'err',
      filter: r => r.success && !r.desc },
    { key: 'desc-too-short', label: 'Description menor a 80 caracteres', sev: 'warn',
      filter: r => r.success && r.desc && r.descLen < 80 },
    { key: 'desc-too-long', label: 'Description mayor a 165 caracteres', sev: 'warn',
      filter: r => r.success && r.descLen > 165 },
    { key: 'h1-missing', label: 'Sin H1', sev: 'err',
      filter: r => r.success && r.h1Count === 0 },
    { key: 'h1-multiple', label: 'Mas de un H1', sev: 'warn',
      filter: r => r.success && r.h1Count > 1 },
    { key: 'canonical-missing', label: 'Sin URL canonica', sev: 'warn',
      filter: r => r.success && !r.canonical },
    { key: 'schema-missing', label: 'Sin Schema markup', sev: 'warn',
      filter: r => r.success && r.schemaCount === 0 },
    { key: 'og-image-missing', label: 'Sin og:image (mala vista al compartir)', sev: 'warn',
      filter: r => r.success && !r.og_image },
    { key: 'noindex', label: 'Pagina con noindex', sev: 'err',
      filter: r => r.success && !r.indexable },
    { key: 'imgs-no-alt', label: 'Imagenes sin atributo alt', sev: 'warn',
      filter: r => r.success && r.imgSinAlt > 0,
      countFn: rs => rs.reduce((s, r) => s + (r.imgSinAlt || 0), 0) },
    { key: 'http-error', label: 'Errores HTTP o sin respuesta', sev: 'err',
      filter: r => !r.success },
  ];

  const issues = issueDefs.map(d => {
    const matches = results.filter(d.filter);
    const count = d.countFn ? d.countFn(matches) : matches.length;
    return { key: d.key, label: d.label, sev: d.sev, count, urls: matches.map(r => r.url), pageCount: matches.length };
  }).filter(i => i.count > 0);

  // Duplicates
  const titleMap = new Map();
  const descMap = new Map();
  const h1Map = new Map();
  success.forEach(r => {
    if (r.title) addToMap(titleMap, r.title, r.url);
    if (r.desc) addToMap(descMap, r.desc, r.url);
    if (r.firstH1) addToMap(h1Map, r.firstH1, r.url);
  });

  const duplicates = [];
  [...titleMap.entries()].forEach(([text, urls]) => {
    if (urls.length > 1) duplicates.push({ type: 'Title', text, urls });
  });
  [...descMap.entries()].forEach(([text, urls]) => {
    if (urls.length > 1) duplicates.push({ type: 'Description', text, urls });
  });
  [...h1Map.entries()].forEach(([text, urls]) => {
    if (urls.length > 1) duplicates.push({ type: 'H1', text, urls });
  });
  duplicates.sort((a, b) => b.urls.length - a.urls.length);

  const totalScore = success.reduce((s, r) => s + (r.score || 0), 0);
  const avgScore = success.length ? Math.round(totalScore / success.length) : 0;

  return {
    total: results.length, success: success.length, failed: failed.length,
    avgScore, issues, duplicates,
  };
}

function addToMap(map, key, value) {
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(value);
}

// ============================================================
// Render results
// ============================================================

function finalize() {
  showStep('results');
  const agg = aggregate(state.results);
  state.aggregate = agg;
  renderSummary(agg);
  renderIssues(agg.issues);
  renderTech(state.homepageTech || []);
  renderDuplicates(agg.duplicates);
  renderTable();

  document.getElementById('res-sub').textContent =
    `${agg.total} paginas analizadas en ${state.hostname} — Score promedio: ${agg.avgScore}/100${state.cancelled ? ' (auditoria cancelada)' : ''}`;
}

function renderSummary(agg) {
  const totalIssues = agg.issues.reduce((s, i) => s + i.count, 0);
  const html = `
    <div class="sum-card">
      <div class="sum-num">${agg.total}</div>
      <div class="sum-lbl">Paginas auditadas</div>
      <div class="sum-desc">${agg.success} ok · ${agg.failed} con error</div>
    </div>
    <div class="sum-card score">
      <div class="sum-num">${agg.avgScore}</div>
      <div class="sum-lbl">Score promedio</div>
      <div class="sum-desc">${agg.avgScore >= 80 ? 'Excelente' : agg.avgScore >= 60 ? 'Buena base' : agg.avgScore >= 40 ? 'Necesita mejoras' : 'Atencion urgente'}</div>
    </div>
    <div class="sum-card ${totalIssues > 0 ? 'warn' : 'ok'}">
      <div class="sum-num">${totalIssues}</div>
      <div class="sum-lbl">Issues totales</div>
      <div class="sum-desc">${agg.issues.length} tipos de problema</div>
    </div>
    <div class="sum-card ${agg.duplicates.length > 0 ? 'warn' : 'ok'}">
      <div class="sum-num">${agg.duplicates.length}</div>
      <div class="sum-lbl">Duplicados</div>
      <div class="sum-desc">${agg.duplicates.length === 0 ? 'Sin duplicados' : 'Title/desc/H1 repetidos'}</div>
    </div>
  `;
  document.getElementById('sum-grid').innerHTML = html;
}

function renderIssues(issues) {
  document.getElementById('iss-count').textContent = issues.length;
  const el = document.getElementById('iss-list');
  if (issues.length === 0) {
    el.innerHTML = '<div class="no-issues">Sin problemas detectados — excelente trabajo.</div>';
    return;
  }
  el.innerHTML = issues.map(iss => `
    <div class="issue" data-issue="${escAttr(iss.key)}" title="Click para ver las paginas afectadas en la tabla">
      <div class="issue-dot ${iss.sev}"></div>
      <div class="issue-text">${escHtml(iss.label)}</div>
      <div class="issue-count">${iss.pageCount || iss.count}</div>
    </div>
  `).join('');
  el.querySelectorAll('.issue').forEach(item => {
    item.addEventListener('click', () => {
      const key = item.getAttribute('data-issue');
      filterByIssue(key);
    });
  });
}

function filterByIssue(key) {
  state.activeIssueKey = key;
  state.searchTerm = '';
  document.getElementById('tbl-search').value = '';
  state.currentFilter = 'issues';
  document.querySelectorAll('.tbl-filter').forEach(b =>
    b.classList.toggle('on', b.getAttribute('data-filter') === 'issues')
  );
  renderTable();
  document.querySelector('.tbl-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderTech(techs) {
  document.getElementById('tech-count').textContent = techs.length;
  const el = document.getElementById('tech-grid');
  if (techs.length === 0) {
    el.innerHTML = '<div style="color:var(--ink3);font-size:13px">No se detectaron tecnologias en la homepage.</div>';
    return;
  }
  el.innerHTML = techs.map(t => `
    <span class="tech-pill">
      <span class="dot" style="background:${t.color}"></span>
      ${escHtml(t.name)}
    </span>
  `).join('');
}

function renderDuplicates(dups) {
  const sec = document.getElementById('dups-section');
  if (dups.length === 0) { sec.style.display = 'none'; return; }
  sec.style.display = 'block';
  document.getElementById('dup-count').textContent = dups.length;
  document.getElementById('dup-list').innerHTML = dups.slice(0, 30).map(d => `
    <div class="dup-group">
      <div class="dup-text">
        ${escHtml(d.text.length > 200 ? d.text.slice(0, 200) + '…' : d.text)}
        <span class="dup-tag">${escHtml(d.type)} × ${d.urls.length}</span>
      </div>
      <div class="dup-urls">
        ${d.urls.slice(0, 5).map(u => `<div class="dup-url" title="${escAttr(u)}">${escHtml(stripOrigin(u))}</div>`).join('')}
        ${d.urls.length > 5 ? `<div class="dup-url" style="font-style:italic">…y ${d.urls.length - 5} mas</div>` : ''}
      </div>
    </div>
  `).join('');
}

// ============================================================
// Table render with filter / sort / search
// ============================================================

function renderTable() {
  const allResults = state.results;
  let filtered = allResults;

  // Filter
  if (state.currentFilter === 'errors') {
    filtered = filtered.filter(r => !r.success);
  } else if (state.currentFilter === 'issues') {
    if (state.activeIssueKey && state.aggregate) {
      const iss = state.aggregate.issues.find(i => i.key === state.activeIssueKey);
      if (iss) {
        const urlSet = new Set(iss.urls);
        filtered = filtered.filter(r => urlSet.has(r.url));
      } else {
        filtered = filtered.filter(r => hasAnyIssue(r));
      }
    } else {
      filtered = filtered.filter(r => hasAnyIssue(r));
    }
  }

  // Search
  if (state.searchTerm) {
    const t = state.searchTerm;
    filtered = filtered.filter(r =>
      (r.url || '').toLowerCase().includes(t) ||
      (r.title || '').toLowerCase().includes(t) ||
      (r.desc || '').toLowerCase().includes(t)
    );
  }

  // Sort
  const { col, dir } = state.currentSort;
  filtered.sort((a, b) => {
    const va = sortValue(a, col);
    const vb = sortValue(b, col);
    if (va < vb) return dir === 'asc' ? -1 : 1;
    if (va > vb) return dir === 'asc' ? 1 : -1;
    return 0;
  });

  // Update sort indicators
  document.querySelectorAll('th[data-sort]').forEach(th => {
    th.classList.remove('sort-asc', 'sort-desc');
    if (th.getAttribute('data-sort') === col) {
      th.classList.add(dir === 'asc' ? 'sort-asc' : 'sort-desc');
    }
  });

  // Render rows
  const body = document.getElementById('tbl-body');
  if (!filtered.length) {
    body.innerHTML = '<tr><td colspan="10" class="tbl-empty">No hay resultados con los filtros actuales.</td></tr>';
  } else {
    body.innerHTML = filtered.map(r => renderRow(r)).join('');
  }

  document.getElementById('tbl-count').textContent =
    `${filtered.length} resultado${filtered.length === 1 ? '' : 's'}` +
    (filtered.length !== allResults.length ? ` (de ${allResults.length})` : '') +
    (state.activeIssueKey ? ` · filtrado por: ${getIssueLabel(state.activeIssueKey)}` : '');
}

function getIssueLabel(key) {
  const iss = state.aggregate?.issues.find(i => i.key === key);
  return iss ? iss.label : key;
}

function hasAnyIssue(r) {
  if (!r.success) return true;
  if (!r.title || r.titleLen < 30 || r.titleLen > 65) return true;
  if (!r.desc || r.descLen < 80 || r.descLen > 165) return true;
  if (r.h1Count !== 1) return true;
  if (!r.canonical) return true;
  if (r.schemaCount === 0) return true;
  if (!r.indexable) return true;
  if (r.imgSinAlt > 0) return true;
  return false;
}

function sortValue(r, col) {
  switch (col) {
    case 'url': return r.url || '';
    case 'status': return r.status || 0;
    case 'score': return r.score || 0;
    case 'title': return (r.title || '').toLowerCase();
    case 'descLen': return r.descLen || 0;
    case 'h1Count': return r.h1Count || 0;
    case 'canonical': return r.canonical ? 1 : 0;
    case 'schemaCount': return r.schemaCount || 0;
    case 'indexable': return r.indexable ? 1 : 0;
    case 'imgSinAlt': return r.imgSinAlt || 0;
    default: return 0;
  }
}

function renderRow(r) {
  const statusCls = !r.success ? 'st-err' : (r.status >= 200 && r.status < 300 ? 'st-200' : r.status < 400 ? 'st-3xx' : 'st-4xx');
  const statusTxt = r.status || 'ERR';
  const scoreCls = r.score >= 70 ? 'sc-high' : r.score >= 40 ? 'sc-mid' : 'sc-low';
  const titleLenCls = !r.title ? 'len-err' : (r.titleLen < 30 || r.titleLen > 65) ? 'len-warn' : 'len-ok';
  const descLenCls = !r.desc ? 'len-err' : (r.descLen < 80 || r.descLen > 165) ? 'len-warn' : 'len-ok';
  const h1Cls = r.h1Count === 1 ? 'len-ok' : r.h1Count === 0 ? 'len-err' : 'len-warn';

  const path = stripOrigin(r.url);
  const titleDisplay = r.title || (r.success ? '(sin title)' : '—');

  return `<tr>
    <td class="cell-url">
      <a class="cell-url-link" href="${escAttr(r.url)}" target="_blank" rel="noopener" title="${escAttr(r.url)}">${escHtml(path)}</a>
    </td>
    <td><span class="cell-status ${statusCls}">${statusTxt}</span></td>
    <td>${r.success ? `<span class="score-pill ${scoreCls}">${r.score}</span>` : '<span style="color:var(--ink3)">—</span>'}</td>
    <td class="cell-title" title="${escAttr(r.title || '')}">
      ${escHtml(titleDisplay)}
      ${r.success ? `<span class="len-tag ${titleLenCls}">${r.titleLen}</span>` : ''}
    </td>
    <td class="cell-num">
      ${r.success ? `<span class="${descLenCls}">${r.descLen}</span>` : '—'}
    </td>
    <td class="cell-num">
      ${r.success ? `<span class="${h1Cls}">${r.h1Count}</span>` : '—'}
    </td>
    <td>${r.success ? (r.canonical ? '<span class="dot-yes" title="Canonical presente"></span>' : '<span class="dot-no" title="Sin canonical"></span>') : '—'}</td>
    <td class="cell-num">${r.success ? (r.schemaCount > 0 ? `<span class="len-ok">${r.schemaCount}</span>` : '<span class="dot-warn"></span>') : '—'}</td>
    <td>${r.success ? (r.indexable ? '<span class="dot-yes"></span>' : '<span class="dot-no" title="noindex"></span>') : '—'}</td>
    <td class="cell-num">${r.success ? (r.imgSinAlt > 0 ? `<span class="len-warn">${r.imgSinAlt}</span>` : `<span class="len-ok">0</span>`) : '—'}</td>
  </tr>`;
}

// ============================================================
// CSV export
// ============================================================

function exportCSV() {
  if (!state.results.length) return;
  const cols = [
    ['URL', r => r.url],
    ['Status', r => r.status || 'ERR'],
    ['Success', r => r.success ? 'Si' : 'No'],
    ['Error', r => r.error || ''],
    ['Score', r => r.score || ''],
    ['Title', r => r.title || ''],
    ['Title Length', r => r.titleLen || 0],
    ['Description', r => r.desc || ''],
    ['Description Length', r => r.descLen || 0],
    ['H1 Count', r => r.h1Count || 0],
    ['First H1', r => r.firstH1 || ''],
    ['H2 Count', r => r.h2count || 0],
    ['H3 Count', r => r.h3count || 0],
    ['Canonical', r => r.canonical || ''],
    ['Robots', r => r.robots || ''],
    ['Indexable', r => r.indexable ? 'Si' : 'No'],
    ['Schema Types', r => (r.schemaTypes || []).join('; ')],
    ['Schema Count', r => r.schemaCount || 0],
    ['OG Title', r => r.og_title || ''],
    ['OG Description', r => r.og_desc || ''],
    ['OG Image', r => r.og_image || ''],
    ['Twitter Card', r => r.tw_card || ''],
    ['Word Count', r => r.wordCount || 0],
    ['Images Total', r => r.imgTotal || 0],
    ['Images sin Alt', r => r.imgSinAlt || 0],
    ['HTTPS', r => r.isHttps ? 'Si' : 'No'],
  ];

  const header = cols.map(c => c[0]).join(',');
  const rows = state.results.map(r =>
    cols.map(c => csvEscape(c[1](r))).join(',')
  );
  // BOM so Excel detects UTF-8 properly
  const csv = '\uFEFF' + header + '\n' + rows.join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `audit-${state.hostname}-${dateStamp()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function csvEscape(v) {
  if (v == null) return '';
  const s = String(v);
  if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function dateStamp() {
  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes());
}

// ============================================================
// Helpers
// ============================================================

async function timedFetch(url, options = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), CONFIG.fetchTimeout);
  try {
    const res = await fetch(url, {
      ...options,
      signal: ctrl.signal,
      credentials: 'omit',
      redirect: 'follow',
    });
    return res;
  } catch (e) {
    return null;
  } finally {
    clearTimeout(t);
  }
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function escHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function escAttr(s) { return escHtml(s); }
