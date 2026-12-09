# WebAnalyzer Pro v4.0

![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)
![Manifest: V3](https://img.shields.io/badge/Manifest-V3-blue.svg)
![Version: 4.0.0](https://img.shields.io/badge/Version-4.0.0-black.svg)

Extensión de Chrome (**Manifest V3**) de código abierto escrita en **TypeScript + Vite** para auditoría SEO, técnica, de seguridad HTTP, preparación para IA (GEO), rendimiento, diseño, medios y stack tecnológico de páginas individuales o sitios completos.

---

## Módulos principales (v4.0)

- **Resumen Ejecutivo & Scoring SEO (0–100)**: evaluación en tiempo real con alertas ordenadas por severidad, validación de longitud óptima de `<title>` (30–65), `<meta description>` (80–165) y `<h1>` (20–70 caracteres), y exportación directa a **PDF vectorial** (`jsPDF` + `jspdf-autotable`), **Markdown (listo para IA)** o **JSON**.
- **Detección Multicapa de Tecnologías + Hosting & Dominio**:
  - Inspección en 4 capas: globals JS reales en `world: "MAIN"`, recursos cargados (`PerformanceResourceTiming`), señales DOM/meta y cabeceras HTTP crudas vía `chrome.webRequest`.
  - Auto-detección de temas y plugins de WordPress (+50 conocidos + detección automática de plugins en `/wp-content/plugins/`).
  - Resolución de proveedor de hosting, IP, ASN, ubicación, registrador de dominio, nameservers y fecha de expiración (DoH Google/Cloudflare + RDAP directo + 3 niveles de fallback IP).
- **SEO & Schema JSON-LD**: auditoría completa de meta tags, encabezados H1–H3, Open Graph, Twitter Cards y datos estructurados JSON-LD con soporte recursivo para `@graph`.
- **Simulador SERP & Social Preview**: vista previa interactiva en vivo para **Google Search (Desktop / Mobile)** y tarjetas sociales (**WhatsApp / Facebook / X**) con edición en tiempo real de Title y Meta Description.
- **Seguridad HTTP & GEO / AI Readiness**:
  - Calificación de seguridad HTTP (**A+ a F**) analizando `HSTS`, `CSP`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` y contenido mixto HTTP.
  - Verificación de archivos técnicos (`/robots.txt`, `/sitemap.xml`, `/llms.txt`, `/ads.txt`).
  - Auditoría **GEO (0–100)** y estado de acceso para crawlers de IA (`GPTBot`, `OAI-SearchBot`, `ClaudeBot`, `PerplexityBot`, `Google-Extended`, `CCBot`).
- **Contenido, Core Web Vitals & Accesibilidad (a11y)**:
  - Métricas reales (`TTFB`, `FCP`, `LCP`, `CLS`), desglose visual del peso transferido por tipo de recurso (`Imágenes`, `JS`, `CSS`, `Fuentes`, `Otros`).
  - Auditoría de accesibilidad (0–100): saltos de jerarquía de encabezados, botones sin etiqueta accesible, inputs sin `<label>` y enlaces vacíos.
- **Links & Verificador de Enlaces Rotos**: conteo real de enlaces internos/externos, etiquetas `nofollow`/`sponsored` y comprobación en lote de códigos HTTP (`200`, `301`, `404`, `ERR`) con filtro de enlaces rotos.
- **Diseño (Paleta & Tipografía)**: extracción de paleta de colores con copia rápida de HEX o variables `:root` CSS, y detección de fuentes de encabezados y cuerpo.
- **Medios & Capturas de Pantalla**:
  - Captura de pantalla visible o **página completa** (scroll-stitching automático con ocultación de elementos fijos/sticky) en PNG, JPG o WebP.
  - Galería inteligente de imágenes (incluye lazy-load, `srcset`, `<picture>`, fondos CSS, Elementor y recursos cargados) con descarga individual o por lote y conversión de formato.
- **Soluciones Contextuales**: guía paso a paso priorizada y adaptada a la plataforma detectada (WordPress, Shopify, Next.js, Astro, Webflow, Wix, etc.).
- **Site Audit (Sitio completo)**: rastreo vía `robots.txt` / sitemaps recursivos o crawler interno, tarjeta de **Seguridad HTTP & GEO/IA**, detección de duplicados (Title, Description, H1), filtrado y exportación a **PDF multi-página**, **CSV**, **Markdown (IA)** y **JSON**.
- **Interfaz moderna**: diseño minimalista de alta legibilidad, modo claro/oscuro persistente e internacionalización completa **ES / EN**.

---

## Instalación rápida en Chrome (sin programar)

1. Haz clic en el botón verde **Code → Download ZIP** (o descarga el ZIP desde **Releases**).
2. Descomprime el archivo descargado (`webanalyzer-pro-main.zip`).
3. Abre `chrome://extensions/` en Google Chrome.
4. Activa **Modo desarrollador** (esquina superior derecha).
5. Haz clic en **Cargar descomprimida** y selecciona la carpeta **`dist/`** dentro de la carpeta descomprimida.

## Desarrollo y compilación (opcional)

```bash
npm install
npm run check   # TypeScript typecheck + recompila dist/
```

---

## Licencia

Distribuido bajo la licencia **MIT** (Código Abierto). Consulta el archivo [LICENSE](./LICENSE) para más detalles.

**WebAnalyzer Pro v4.0** · by Conexión Digital MM
