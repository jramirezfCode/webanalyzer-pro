import { getSavedLang, getSavedTheme } from "../shared/i18n";

interface CaptureSlice {
  y: number;
  dataUrl: string;
}

interface CapturePayload {
  hostname: string;
  format: "png" | "jpeg" | "webp";
  viewportWidth: number;
  viewportHeight: number;
  totalHeight: number;
  slices: CaptureSlice[];
}

function loadImg(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = dataUrl;
  });
}

function dateStamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

function sanitize(s: string): string {
  return s.replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "") || "page";
}

async function downloadCanvas(
  canvas: HTMLCanvasElement,
  format: "png" | "jpeg" | "webp",
  hostname: string
): Promise<void> {
  const mime = `image/${format}`;
  let exportCanvas = canvas;
  if (format === "jpeg") {
    const c = document.createElement("canvas");
    c.width = canvas.width;
    c.height = canvas.height;
    const ctx = c.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(canvas, 0, 0);
      exportCanvas = c;
    }
  }
  const blob = await new Promise<Blob>((resolve, reject) => {
    exportCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("toBlob failed"))),
      mime,
      format === "png" ? undefined : 0.92
    );
  });
  const ext = format === "jpeg" ? "jpg" : format;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `fullpage-${sanitize(hostname)}-${dateStamp()}.${ext}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}

document.addEventListener("DOMContentLoaded", async () => {
  document.documentElement.setAttribute("data-theme", getSavedTheme());
  const isEn = getSavedLang() === "en";

  const statusEl = document.getElementById("cap-status")!;
  const metaEl = document.getElementById("cap-meta")!;
  const titleEl = document.getElementById("cap-hdr-title")!;
  const wrapEl = document.getElementById("preview-wrap")!;
  const canvas = document.getElementById("out-canvas") as HTMLCanvasElement;

  if (isEn) {
    titleEl.textContent = "Full-Page Screenshot";
    document.getElementById("dl-png")!.textContent = "Download PNG";
    document.getElementById("dl-jpg")!.textContent = "Download JPG";
    document.getElementById("dl-webp")!.textContent = "Download WebP";
  }

  const params = new URLSearchParams(location.search);
  const id = params.get("id") || "";
  if (!id) {
    statusEl.textContent = isEn ? "No capture data found." : "No se encontraron datos de captura.";
    return;
  }

  const payload = await new Promise<CapturePayload | null>((resolve) => {
    chrome.runtime.sendMessage({ action: "getCapturePayload", id }, (res) => {
      if (chrome.runtime.lastError || !res?.success) resolve(null);
      else resolve(res.payload as CapturePayload);
    });
  });

  if (!payload || !payload.slices.length) {
    statusEl.textContent = isEn
      ? "Capture expired or empty. Please run Full Page capture again."
      : "La captura expiró o está vacía. Vuelve a ejecutar Página completa.";
    return;
  }

  const images = await Promise.all(payload.slices.map((s) => loadImg(s.dataUrl)));
  const first = images[0];
  const scale = first.width / (payload.viewportWidth || first.width);
  const lastIdx = payload.slices.length - 1;
  const lastY = payload.slices[lastIdx].y;
  const totalH = Math.min(
    Math.max(Math.round(lastY * scale) + images[lastIdx].height, first.height),
    32000
  );

  canvas.width = first.width;
  canvas.height = totalH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let i = 0; i < images.length; i++) {
    const destY = Math.round(payload.slices[i].y * scale);
    ctx.drawImage(images[i], 0, destY);
  }

  wrapEl.style.display = "block";
  metaEl.textContent = `${payload.hostname} · ${payload.slices.length} ${isEn ? "screens" : "pantallas"} · ${canvas.width}×${canvas.height}px`;
  statusEl.textContent = isEn
    ? `Full-page capture ready (${payload.slices.length} screens stitched).`
    : `Captura completa lista (${payload.slices.length} pantallas unidas en una sola imagen).`;

  document.getElementById("dl-png")?.addEventListener("click", () => {
    void downloadCanvas(canvas, "png", payload.hostname);
  });
  document.getElementById("dl-jpg")?.addEventListener("click", () => {
    void downloadCanvas(canvas, "jpeg", payload.hostname);
  });
  document.getElementById("dl-webp")?.addEventListener("click", () => {
    void downloadCanvas(canvas, "webp", payload.hostname);
  });

  // Auto-download immediately in the user's chosen format
  void downloadCanvas(canvas, payload.format || "png", payload.hostname);
});
