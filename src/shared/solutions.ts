import type { Lang, PlatformKey } from "./types";

type StepMap = Record<string, Partial<Record<PlatformKey, string[]>>>;

const STEPS_ES: StepMap = {
  no_title: {
    wordpress: [
      "Instala Yoast SEO o Rank Math en tu WordPress.",
      "En el editor de la página, desplázate al bloque SEO del plugin.",
      "Escribe el título en 'SEO Title' (30–65 caracteres) con la keyword principal al inicio.",
    ],
    shopify: [
      "En Shopify Admin, ve a Tienda online → Páginas o Productos.",
      "Abre la sección 'Edición SEO del sitio web' al final de la página.",
      "Completa 'Título de la página' (30–65 caracteres) y guarda.",
    ],
    wix: [
      "En el Editor Wix, abre Configuración de página → SEO básico.",
      "Completa 'Título SEO' con 30–65 caracteres y publica el sitio.",
    ],
    webflow: [
      "En Webflow Designer, abre Pages → SEO Settings de la página.",
      "Completa el campo 'Title Tag' (30–65 caracteres) y publica.",
    ],
    next: [
      "En App Router exporta: export const metadata = { title: '...' }.",
      "En Pages Router usa <Head><title>...</title></Head>.",
    ],
    astro: [
      "Pasa una prop `title` a tu Layout base y renderízala dentro de <head><title>{title}</title></head>.",
    ],
    generic: [
      "Ubica la plantilla HTML principal de tu sitio.",
      "Agrega dentro de <head>: <title>Keyword principal | Marca</title> (30–65 caracteres).",
    ],
  },
  title_short: {
    wordpress: [
      "Edita el campo 'SEO Title' en Yoast SEO o Rank Math.",
      "Amplía el título a 50–60 caracteres añadiendo la keyword principal y tu marca.",
    ],
    generic: [
      "El <title> tiene menos de 30 caracteres.",
      "Amplíalo a 50–60 caracteres combinando keyword principal + propuesta de valor o marca.",
    ],
  },
  title_long: {
    wordpress: [
      "Acorta el 'SEO Title' en Yoast SEO o Rank Math por debajo de 65 caracteres.",
      "Conserva la palabra clave principal al inicio para evitar recortes en Google.",
    ],
    generic: [
      "El <title> supera los 65 caracteres y Google lo truncará en resultados.",
      "Elimina palabras secundarias al final y mantén la keyword principal al inicio.",
    ],
  },
  no_desc: {
    wordpress: [
      "En Yoast SEO o Rank Math, completa el campo 'Meta Description' (80–165 caracteres).",
      "Resume el beneficio principal de la página e incluye una llamada a la acción.",
    ],
    shopify: [
      "En Shopify Admin → Edición SEO del sitio web, completa 'Meta description' (80–165 caracteres).",
    ],
    next: [
      "Define `description` en `export const metadata` (App Router) o `<meta name=\"description\">` en `<Head>`.",
    ],
    generic: [
      "Agrega en <head>: <meta name=\"description\" content=\"...\"> (80–165 caracteres).",
      "Incluye la keyword principal y un llamado a la acción claro.",
    ],
  },
  desc_short: {
    generic: [
      "La meta description tiene menos de 80 caracteres y Google puede ignorarla.",
      "Amplíala a 130–155 caracteres describiendo el beneficio para el usuario.",
    ],
  },
  desc_long: {
    generic: [
      "La meta description supera los 165 caracteres y se recortará en Google.",
      "Coloca el mensaje clave y el CTA dentro de los primeros 155 caracteres.",
    ],
  },
  no_h1: {
    wordpress: [
      "Asegúrate de que el título principal use la etiqueta <h1> (en Elementor, widget Heading → etiqueta HTML H1).",
      "Verifica que el tema no oculte el título principal.",
    ],
    generic: [
      "Agrega exactamente un <h1> visible con el tema principal de la página.",
      "Incluye la palabra clave objetivo de forma natural.",
    ],
  },
  multiple_h1: {
    wordpress: [
      "Revisa los bloques Heading o widgets de Elementor y deja solo el título principal como H1.",
      "Cambia los H1 secundarios a H2 o H3 para mantener una jerarquía limpia.",
    ],
    generic: [
      "Deja un único <h1> para el título principal de la página.",
      "Convierte los demás <h1> en <h2> o <h3> según su jerarquía.",
    ],
  },
  h1_short: {
    wordpress: [
      "Evita H1 genéricos o muy cortos como 'Inicio' o 'Servicios' (menos de 20 caracteres).",
      "En el editor o Elementor, amplía el H1 a 20–70 caracteres incluyendo la palabra clave principal y tu propuesta de valor.",
    ],
    generic: [
      "El <h1> tiene menos de 20 caracteres, lo que aporta poco contexto semántico para SEO.",
      "Redacta un H1 descriptivo de 20–70 caracteres que incluya el tema y la keyword principal de la página.",
    ],
  },
  h1_long: {
    wordpress: [
      "Acorta el encabezado H1 a un rango de 20–70 caracteres para mantener claridad visual y enfoque semántico.",
      "Mueve el texto complementario a un subtítulo H2 o párrafo introductorio debajo del H1.",
    ],
    generic: [
      "El <h1> supera los 70 caracteres y diluye el peso de las palabras clave principales.",
      "Resúmelo a 20–70 caracteres y traslada los detalles secundarios a un subtítulo o párrafo.",
    ],
  },
  noindex: {
    wordpress: [
      "Verifica en Ajustes → Lectura que 'Disuadir a los motores de búsqueda' esté desactivado.",
      "Revisa en Yoast / Rank Math → Avanzado que la página esté configurada como 'Index'.",
    ],
    generic: [
      "Esta página contiene `<meta name=\"robots\" content=\"noindex\">`, lo que impide su aparición en Google.",
      "Si deseas posicionarla, elimina `noindex` de la etiqueta meta robots o de la cabecera HTTP `X-Robots-Tag`.",
    ],
  },
  no_canonical: {
    wordpress: [
      "Con Yoast SEO o Rank Math, verifica en la pestaña Avanzado que la URL canónica esté definida.",
    ],
    next: [
      "En App Router usa `alternates: { canonical: 'https://...' }` dentro de `metadata`.",
    ],
    generic: [
      "Agrega en <head>: <link rel=\"canonical\" href=\"https://tudominio.com/ruta/\">.",
      "Usa siempre la URL absoluta preferida (con o sin www de forma consistente).",
    ],
  },
  no_https: {
    generic: [
      "Activa un certificado SSL/TLS (Let's Encrypt o Cloudflare) en tu hosting.",
      "Configura redirección permanente 301 de http:// hacia https://.",
    ],
  },
  no_og_image: {
    wordpress: [
      "En Yoast SEO o Rank Math, abre la pestaña Social y sube una imagen de 1200×630 px.",
    ],
    next: [
      "Configura `openGraph: { images: [{ url: 'https://...' }] }` en `metadata`.",
    ],
    generic: [
      "Agrega en <head>: <meta property=\"og:image\" content=\"https://tudominio.com/og.jpg\">.",
      "Usa formato JPG/PNG de 1200×630 px accesible públicamente.",
    ],
  },
  no_schema: {
    wordpress: [
      "Activa el módulo Schema en Rank Math o Yoast SEO y asigna el tipo adecuado (Organization, LocalBusiness, Article, Product).",
      "Valida el resultado en Google Rich Results Test.",
    ],
    generic: [
      "Agrega un bloque <script type=\"application/ld+json\"> en <head> con el tipo Schema adecuado.",
      "Valida la sintaxis en search.google.com/test/rich-results.",
    ],
  },
  imgs_no_alt: {
    wordpress: [
      "En Medios → Biblioteca o en el editor de bloques, completa el campo 'Texto alternativo' de cada imagen.",
    ],
    generic: [
      "Añade `alt=\"Descripción concisa\"` a todas las imágenes informativas.",
      "Para imágenes puramente decorativas, usa `alt=\"\"` explícitamente.",
    ],
  },
};

const STEPS_EN: StepMap = {
  no_title: {
    wordpress: [
      "Install Yoast SEO or Rank Math on WordPress.",
      "In the page editor, fill the 'SEO Title' field (30–65 chars) with your main keyword first.",
    ],
    shopify: [
      "In Shopify Admin, open Online Store → Pages or Products → Edit website SEO.",
      "Fill 'Page title' (30–65 characters) and save.",
    ],
    next: [
      "In App Router export `export const metadata = { title: '...' }`.",
      "In Pages Router use `<Head><title>...</title></Head>`.",
    ],
    generic: [
      "Open your main HTML template.",
      "Add inside <head>: <title>Main Keyword | Brand</title> (30–65 chars).",
    ],
  },
  title_short: {
    generic: [
      "The <title> is under 30 characters.",
      "Expand it to 50–60 characters combining main keyword + value proposition or brand.",
    ],
  },
  title_long: {
    generic: [
      "The <title> exceeds 65 characters and may be truncated in Google SERPs.",
      "Trim secondary words at the end while keeping the main keyword up front.",
    ],
  },
  no_desc: {
    wordpress: [
      "In Yoast SEO or Rank Math, fill 'Meta Description' (80–165 chars) with a clear call to action.",
    ],
    next: [
      "Set `description` in `export const metadata` (App Router) or `<meta name=\"description\">` in `<Head>`.",
    ],
    generic: [
      "Add inside <head>: <meta name=\"description\" content=\"...\"> (80–165 chars).",
      "Include the main keyword and a compelling call to action.",
    ],
  },
  desc_short: {
    generic: [
      "Meta description is under 80 characters and Google may auto-generate a snippet.",
      "Expand it to 130–155 characters highlighting the core benefit.",
    ],
  },
  desc_long: {
    generic: [
      "Meta description exceeds 165 characters and will be truncated.",
      "Place the core value proposition within the first 155 characters.",
    ],
  },
  no_h1: {
    wordpress: [
      "Ensure the main page title renders as <h1> (in Elementor: Heading widget → HTML Tag H1).",
    ],
    generic: [
      "Add exactly one visible <h1> representing the primary topic of the page.",
    ],
  },
  multiple_h1: {
    generic: [
      "Keep only one <h1> for the primary title.",
      "Change secondary <h1> tags to <h2> or <h3> for proper hierarchy.",
    ],
  },
  h1_short: {
    wordpress: [
      "Avoid generic or overly short H1s like 'Home' or 'About' (under 20 characters).",
      "Expand the H1 to 20–70 characters with your primary keyword and clear topic context.",
    ],
    generic: [
      "The <h1> is under 20 characters, providing weak semantic context for SEO.",
      "Rewrite it to 20–70 characters clearly describing the page topic and main keyword.",
    ],
  },
  h1_long: {
    generic: [
      "The <h1> exceeds 70 characters, which dilutes keyword focus and readability.",
      "Shorten it to 20–70 characters and move supporting copy to a subtitle or intro paragraph.",
    ],
  },
  noindex: {
    wordpress: [
      "Check Settings → Reading and make sure 'Discourage search engines' is unchecked.",
      "Verify Yoast / Rank Math → Advanced is set to 'Index'.",
    ],
    generic: [
      "This page has a `noindex` directive blocking search engine indexing.",
      "Remove `noindex` from meta robots or `X-Robots-Tag` if you want it indexed.",
    ],
  },
  no_canonical: {
    next: [
      "In App Router set `alternates: { canonical: 'https://...' }` inside `metadata`.",
    ],
    generic: [
      "Add inside <head>: <link rel=\"canonical\" href=\"https://yourdomain.com/path/\">.",
    ],
  },
  no_https: {
    generic: [
      "Enable an SSL/TLS certificate (Let's Encrypt or Cloudflare) on your hosting.",
      "Configure a 301 redirect from http:// to https://.",
    ],
  },
  no_og_image: {
    generic: [
      "Add inside <head>: <meta property=\"og:image\" content=\"https://yourdomain.com/og.jpg\">.",
      "Use a publicly accessible 1200×630 px JPG or PNG image.",
    ],
  },
  no_schema: {
    generic: [
      "Add a `<script type=\"application/ld+json\">` block in `<head>` matching your page type.",
      "Validate it with Google Rich Results Test.",
    ],
  },
  imgs_no_alt: {
    generic: [
      "Add concise, descriptive `alt` attributes to all meaningful images.",
      "Use `alt=\"\"` explicitly for purely decorative images.",
    ],
  },
};

export function getSolutionSteps(recKey: string, platform: PlatformKey, lang: Lang): string[] {
  const source = lang === "en" ? STEPS_EN : STEPS_ES;
  const entry = source[recKey];
  if (!entry) return [];
  return entry[platform] || entry.generic || [];
}
