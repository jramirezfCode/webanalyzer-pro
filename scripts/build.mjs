import { build } from "vite";
import { cpSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const dist = resolve(root, "dist");

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

const UNUSED_JSPDF_OPTIONAL_DEPS = new Set(["html2canvas", "canvg", "dompurify"]);
const stubUnusedOptionalDeps = {
  name: "stub-unused-jspdf-optional-deps",
  enforce: "pre",
  resolveId(id) {
    if (UNUSED_JSPDF_OPTIONAL_DEPS.has(id)) return `\0stub:${id}`;
    return null;
  },
  load(id) {
    if (id.startsWith("\0stub:")) return "export default {};";
    return null;
  },
};

// 1. Build popup.html, results.html, capture.html, and background.js (ES modules)
await build({
  root,
  base: "./",
  logLevel: "info",
  plugins: [stubUnusedOptionalDeps],
  build: {
    outDir: dist,
    emptyOutDir: false,
    target: "es2022",
    minify: "esbuild",
    rollupOptions: {
      input: {
        popup: resolve(root, "popup.html"),
        results: resolve(root, "results.html"),
        capture: resolve(root, "capture.html"),
        background: resolve(root, "src/background/index.ts"),
      },
      output: {
        entryFileNames: (chunk) =>
          chunk.name === "background" ? "background.js" : "assets/[name].js",
        chunkFileNames: "assets/[name]-[hash].js",
        assetFileNames: "assets/[name][extname]",
      },
    },
  },
});

// 2. Build content.js as self-contained IIFE (for chrome.scripting.executeScript)
await build({
  root,
  logLevel: "warn",
  build: {
    outDir: dist,
    emptyOutDir: false,
    target: "es2022",
    minify: "esbuild",
    lib: {
      entry: resolve(root, "src/content/index.ts"),
      name: "WebAnalyzerContent",
      formats: ["iife"],
      fileName: () => "content.js",
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
});

// 3. Copy manifest.json and icons into dist/
for (const file of ["manifest.json", "icon16.png", "icon48.png", "icon128.png"]) {
  const srcPath = resolve(root, file);
  if (existsSync(srcPath)) {
    cpSync(srcPath, resolve(dist, file));
  }
}

console.log("WebAnalyzer Pro v4.0 built cleanly to dist/");
