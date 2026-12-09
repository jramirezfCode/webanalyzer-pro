export type ImageExportFormat = "original" | "png" | "jpeg" | "webp";
export type ScreenshotFormat = "png" | "jpeg" | "webp";

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}

function sanitizeName(name: string): string {
  return name.replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "image";
}

function getBaseNameFromUrl(src: string): string {
  try {
    const u = new URL(src);
    const seg = u.pathname.split("/").filter(Boolean).pop() || "image";
    return sanitizeName(seg.replace(/\.[a-z0-9]{2,5}$/i, ""));
  } catch {
    return "image";
  }
}

function getExtFromMime(mime: string, fallback = "png"): string {
  const m = mime.toLowerCase();
  if (m.includes("jpeg") || m.includes("jpg")) return "jpg";
  if (m.includes("webp")) return "webp";
  if (m.includes("svg")) return "svg";
  if (m.includes("gif")) return "gif";
  if (m.includes("avif")) return "avif";
  if (m.includes("png")) return "png";
  return fallback;
}

async function blobToImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

async function dataUrlToImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = dataUrl;
  });
}

/**
 * Downloads any image from the inspected page in its original format
 * or converts it cleanly to PNG, JPG, or WebP using an offscreen Canvas.
 */
export async function downloadConvertedImage(
  src: string,
  format: ImageExportFormat
): Promise<void> {
  if (!/^(https?:\/\/|data:image\/)/i.test(src)) {
    throw new Error("Unsupported image URL protocol");
  }
  const res = await fetch(src, { credentials: "omit" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  const baseName = getBaseNameFromUrl(src);

  if (format === "original") {
    const ext = getExtFromMime(blob.type, "png");
    triggerDownload(blob, `${baseName}.${ext}`);
    return;
  }

  const img = await blobToImage(blob);
  const w = img.naturalWidth || img.width || 800;
  const h = img.naturalHeight || img.height || 600;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");

  if (format === "jpeg") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(img, 0, 0, w, h);

  const mime = `image/${format}`;
  const outBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Conversion failed"))),
      mime,
      format === "png" ? undefined : 0.92
    );
  });
  const ext = format === "jpeg" ? "jpg" : format;
  triggerDownload(outBlob, `${baseName}.${ext}`);
}

/**
 * Downloads multiple selected images sequentially in the chosen format
 * with a short delay between files so Chrome accepts all downloads cleanly.
 */
export async function downloadSelectedImages(
  srcs: string[],
  format: ImageExportFormat,
  onProgress?: (done: number, total: number) => void
): Promise<{ ok: number; failed: number }> {
  let ok = 0;
  let failed = 0;
  for (let i = 0; i < srcs.length; i++) {
    onProgress?.(i + 1, srcs.length);
    try {
      await downloadConvertedImage(srcs[i], format);
      ok++;
    } catch {
      failed++;
    }
    if (i < srcs.length - 1) {
      await new Promise((r) => setTimeout(r, 260));
    }
  }
  return { ok, failed };
}

function captureVisibleFromBg(): Promise<string> {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ action: "captureVisible" }, (res) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      if (!res?.success || !res.dataUrl) {
        reject(new Error(res?.error || "Capture failed"));
        return;
      }
      resolve(res.dataUrl as string);
    });
  });
}

function dateStamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

async function exportCanvasAsFormat(
  canvas: HTMLCanvasElement,
  format: ScreenshotFormat,
  filenamePrefix: string
): Promise<void> {
  const mime = `image/${format}`;
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Export failed"))),
      mime,
      format === "png" ? undefined : 0.92
    );
  });
  const ext = format === "jpeg" ? "jpg" : format;
  triggerDownload(blob, `${filenamePrefix}-${dateStamp()}.${ext}`);
}

/**
 * Captures the currently visible viewport and downloads in PNG / JPG / WebP.
 */
export async function captureViewportScreenshot(
  format: ScreenshotFormat,
  hostname: string
): Promise<void> {
  const dataUrl = await captureVisibleFromBg();
  const img = await dataUrlToImage(dataUrl);
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  if (format === "jpeg") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(img, 0, 0);
  await exportCanvasAsFormat(canvas, format, `screenshot-${sanitizeName(hostname)}`);
}
