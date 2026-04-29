// WebAnalyzer Pro — background.js v3.2
// © Conexión Digital MM — CC BY-NC 4.0
// Service Worker: actualiza el badge automáticamente en cada pestaña

// ─────────────────────────────────────────────
// SCORE RÁPIDO (mismo algoritmo que popup.js)
// ─────────────────────────────────────────────
function countProblems(data) {
  let problems = 0;
  const d = data;

  // Title
  if (!d.title) problems++;
  else if (d.title.length < 30 || d.title.length > 65) problems++;

  // Description
  if (!d.desc) problems++;
  else if (d.desc.length < 80 || d.desc.length > 165) problems++;

  // H1
  if (!d.h1s || d.h1s.length === 0) problems++;
  else if (d.h1s.length > 1) problems++;

  // Canonical
  if (!d.canonical) problems++;

  // HTTPS
  if (!d.security || !d.security.isHttps) problems++;

  // og:image
  if (!d.og_image) problems++;

  // Schema
  if (!d.schemaTypes || !d.schemaTypes.length) problems++;

  // Alt en imágenes
  if (d.images && d.images.sinAlt > 0) problems++;

  return problems;
}

// ─────────────────────────────────────────────
// ACTUALIZAR BADGE PARA UNA PESTAÑA
// ─────────────────────────────────────────────
function updateBadgeForTab(tabId, tabUrl) {
  // Ignorar páginas del sistema
  if (!tabUrl) return;
  let u;
  try { u = new URL(tabUrl); } catch(e) { return; }
  if (["chrome:", "chrome-extension:", "about:", "edge:", "file:"].includes(u.protocol)) {
    chrome.action.setBadgeText({ text: "", tabId: tabId });
    return;
  }

  // Inyectar content.js y analizar
  chrome.scripting.executeScript(
    { target: { tabId: tabId }, files: ["content.js"] },
    () => {
      if (chrome.runtime.lastError) {
        // No se pudo inyectar (página protegida) — limpiar badge
        chrome.action.setBadgeText({ text: "", tabId: tabId });
        return;
      }
      chrome.tabs.sendMessage(tabId, { action: "analyze" }, (res) => {
        if (chrome.runtime.lastError || !res || !res.success) {
          chrome.action.setBadgeText({ text: "", tabId: tabId });
          return;
        }
        const count = countProblems(res.data);
        if (count > 0) {
          chrome.action.setBadgeText({
            text: count > 99 ? "99+" : String(count),
            tabId: tabId
          });
          chrome.action.setBadgeBackgroundColor({
            color: "#B91C1C",
            tabId: tabId
          });
        } else {
          chrome.action.setBadgeText({ text: "", tabId: tabId });
        }
        // Guardar resultado en storage para que el popup lo use directamente
        chrome.storage.session.set({
          ["wa_result_" + tabId]: {
            data: res.data,
            count: count,
            ts: Date.now()
          }
        });
      });
    }
  );
}

// ─────────────────────────────────────────────
// EVENTOS — cuándo actualizar el badge
// ─────────────────────────────────────────────

// 1. Cuando la página termina de cargar completamente
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === "complete" && tab.url) {
    // Esperar un momento para que el JS de la página inicialice
    setTimeout(() => {
      updateBadgeForTab(tabId, tab.url);
    }, 800);
  }
});

// 2. Cuando el usuario cambia de pestaña activa
chrome.tabs.onActivated.addListener((activeInfo) => {
  chrome.tabs.get(activeInfo.tabId, (tab) => {
    if (chrome.runtime.lastError || !tab) return;
    // Si ya tenemos un resultado reciente en cache (< 30 seg), usarlo directamente
    chrome.storage.session.get("wa_result_" + activeInfo.tabId, (stored) => {
      const cached = stored["wa_result_" + activeInfo.tabId];
      if (cached && (Date.now() - cached.ts) < 30000) {
        // Usar cache
        const count = cached.count;
        if (count > 0) {
          chrome.action.setBadgeText({
            text: count > 99 ? "99+" : String(count),
            tabId: activeInfo.tabId
          });
          chrome.action.setBadgeBackgroundColor({
            color: "#B91C1C",
            tabId: activeInfo.tabId
          });
        } else {
          chrome.action.setBadgeText({ text: "", tabId: activeInfo.tabId });
        }
      } else {
        // Sin cache — analizar ahora
        updateBadgeForTab(activeInfo.tabId, tab.url);
      }
    });
  });
});

// 3. Limpiar cache cuando se cierra una pestaña
chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove("wa_result_" + tabId);
});

// 4. Al iniciar el navegador/extensión — analizar la pestaña activa actual
chrome.runtime.onInstalled.addListener(() => {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]) updateBadgeForTab(tabs[0].id, tabs[0].url);
  });
});

chrome.runtime.onStartup.addListener(() => {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]) updateBadgeForTab(tabs[0].id, tabs[0].url);
  });
});
