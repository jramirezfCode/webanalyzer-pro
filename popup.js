// WebAnalyzer Pro — popup.js v3.1
// © Conexión Digital MM — CC BY-NC 4.0

let G = {};
let CURRENT_TAB_URL = "";
let DETECTED_PLATFORM = "generic"; // wordpress | shopify | wix | next | react | generic

// ═══════════════════════════════════════════════════════
// DETECCIÓN DE PLATAFORMA
// ═══════════════════════════════════════════════════════
function detectPlatform(data) {
  const t = data.technologies;
  const cms  = (t.cms || []).map(x => x.name.toLowerCase());
  const tema = (t.tema || []).map(x => x.name.toLowerCase());
  const fr   = (t.frameworks || []).map(x => x.name.toLowerCase());

  if (cms.some(c => c.includes("wordpress"))) return "wordpress";
  if (cms.some(c => c.includes("shopify")))   return "shopify";
  if (cms.some(c => c.includes("wix")))       return "wix";
  if (cms.some(c => c.includes("squarespace")))return "squarespace";
  if (cms.some(c => c.includes("webflow")))   return "webflow";
  if (cms.some(c => c.includes("next.js")))   return "next";
  if (cms.some(c => c.includes("nuxt")))      return "nuxt";
  if (cms.some(c => c.includes("gatsby")))    return "gatsby";
  if (cms.some(c => c.includes("prestashop")))return "prestashop";
  if (cms.some(c => c.includes("magento")))   return "magento";
  if (fr.some(c => c.includes("react")))      return "react";
  if (fr.some(c => c.includes("vue")))        return "vue";
  if (fr.some(c => c.includes("angular")))    return "angular";
  return "generic";
}

function platformLabel(p) {
  const map = {
    wordpress:"WordPress", shopify:"Shopify", wix:"Wix",
    squarespace:"Squarespace", webflow:"Webflow", next:"Next.js",
    nuxt:"Nuxt.js", gatsby:"Gatsby", prestashop:"PrestaShop",
    magento:"Magento", react:"React", vue:"Vue.js", angular:"Angular",
    generic:"Código personalizado"
  };
  return map[p] || "Código personalizado";
}

// ═══════════════════════════════════════════════════════
// PASOS SEGÚN PLATAFORMA
// ═══════════════════════════════════════════════════════
const STEPS = {
  no_title: {
    wordpress: ["Instala Yoast SEO o Rank Math en tu WordPress","En el editor de la página, desplázate al bloque SEO del plugin","Escribe el titulo en el campo 'SEO title' (30-65 caracteres)","Incluye la palabra clave principal al inicio del título"],
    shopify:   ["En Shopify Admin, ve a Tienda en línea → Páginas o Productos","Haz clic en la página y baja hasta 'Edición SEO del sitio web'","Escribe el título en 'Título de la página' (30-65 caracteres)","Guarda los cambios y verifica en Search Preview"],
    wix:       ["En el Editor Wix, selecciona la página en el menú","Ve a Configuración de página → SEO básico","Completa el campo 'Título SEO' con 30-65 caracteres","Publica el sitio para aplicar los cambios"],
    squarespace:["En Pages, edita la página y abre la pestaña SEO","Rellena 'SEO Title' con 30-65 caracteres","Incluye la palabra clave principal al principio","Guarda y verifica en Google Search Console"],
    webflow:   ["En el Designer, selecciona la página en el panel Pages","Abre SEO Settings de la página","Escribe el título en el campo 'Title Tag' (30-65 chars)","Publica el sitio"],
    next:      ["Usa el componente Head de Next.js o la API Metadata","Agrega <title>Tu título aquí</title> en el Head de cada página","Para App Router usa: export const metadata = { title: '...' }","Verifica con next build y revisa el HTML generado"],
    react:     ["Instala react-helmet o usa React Helmet Async","Importa: import { Helmet } from 'react-helmet'","Agrega <Helmet><title>Título</title></Helmet> en cada page","O usa document.title en el useEffect de cada componente"],
    nuxt:      ["Usa useHead() o definePageMeta en cada página","Ejemplo: useHead({ title: 'Tu título' })","O configura en nuxt.config.ts → app.head.title","Verifica con nuxt generate y revisa el HTML"],
    gatsby:    ["Instala gatsby-plugin-react-helmet si no lo tienes","Usa el componente Seo que viene en el starter de Gatsby","Pasa el prop title a cada página: <Seo title='...' />","Reconstruye con gatsby build para verificar"],
    prestashop:["En el panel admin, ve a Catálogo → Productos o CMS","Selecciona la página y ve a la pestaña SEO","Completa 'Meta title' con 30-65 caracteres","Guarda y limpia la caché de PrestaShop"],
    magento:   ["En Admin, ve a la página/producto y abre la pestaña 'Search Engine Optimization'","Escribe el 'Meta Title' con 30-65 caracteres","Guarda y ejecuta: php bin/magento cache:clean","Verifica el HTML generado"],
    generic:   ["Ubica la plantilla HTML principal de tu sitio (ej: index.html, base.html)","Dentro del <head>, agrega o edita: <title>Tu título aquí</title>","Usa 30-65 caracteres con la palabra clave principal al inicio","Sube los cambios a tu servidor y verifica con Ctrl+U"],
  },
  title_short: {
    wordpress: ["En Yoast SEO o Rank Math, abre el editor SEO de la página","El título actual tiene menos de 30 caracteres","Amplíalo añadiendo: keyword | Nombre de tu marca","Apunta a 50-60 caracteres para máximo impacto en Google"],
    shopify:   ["Ve a la página en Shopify Admin → Edición SEO","Expande el título actual añadiendo la categoría del producto o la marca","Apunta a 50-60 caracteres","Ejemplo: 'Camisas de lino hombre | Tu Tienda'"],
    generic:   ["El <title> tiene menos de 30 caracteres","Amplíalo incluyendo: keyword principal + nombre de marca o categoría","Apunta a 50-60 caracteres para máximo impacto","Ejemplo: 'Agencia SEO en Lima | Conexión Digital MM'"],
  },
  title_long: {
    wordpress: ["En Yoast SEO o Rank Math, edita el campo 'SEO title'","El título supera 65 caracteres — Google lo recortará","Elimina palabras secundarias manteniendo las keywords al inicio","Usa la barra de progreso del plugin para no pasarte"],
    generic:   ["El <title> supera los 65 caracteres y Google lo recortará","Elimina palabras redundantes del final del título","Mantén la keyword principal en las primeras palabras","Usa SERPsim.com para previsualizar cómo aparecerá en Google"],
  },
  no_desc: {
    wordpress: ["En Yoast SEO: desplázate al bloque SEO bajo el editor","Escribe la meta descripción en el campo correspondiente (80-165 chars)","En Rank Math: ve a la pestaña 'Edit Snippet' y completa 'Description'","Incluye la palabra clave y una llamada a la acción clara"],
    shopify:   ["En Shopify Admin, edita la página y baja a 'Edición SEO'","Completa el campo 'Meta description' con 80-165 caracteres","Describe el beneficio principal del producto o página","Incluye una llamada a la acción: 'Compra ahora', 'Descubre más'..."],
    wix:       ["En el Editor Wix, ve a Configuración de página → SEO básico","Completa 'Meta Description' con 80-165 caracteres","Describe la página de forma atractiva para el usuario","Incluye la palabra clave de forma natural"],
    next:      ["En el Head o metadata de cada página, agrega la meta description","Para Pages Router: <meta name='description' content='...' />","Para App Router: export const metadata = { description: '...' }","Usa 80-165 caracteres con keyword + llamada a la acción"],
    react:     ["Con react-helmet: <meta name='description' content='...' />","Personaliza la descripción en cada componente de página","Usa 80-165 caracteres describiendo el beneficio principal","Incluye la keyword principal de forma natural"],
    generic:   ["En el <head> de tu HTML, agrega: <meta name='description' content='...'>","Escribe 80-165 caracteres que inviten al clic desde Google","Incluye la keyword principal y una llamada a la acción","Ejemplo: 'Análisis SEO gratuito. Detecta errores en segundos.'"],
  },
  desc_short: {
    generic:   ["La meta description tiene menos de 80 caracteres","Google puede reemplazarla por texto aleatorio de la página","Amplíala describiendo el beneficio principal para el usuario","Apunta a 130-155 caracteres para mejor rendimiento en SERP"],
  },
  desc_long: {
    generic:   ["La meta description supera 165 caracteres — Google la recortará","Conserva el mensaje principal en los primeros 155 caracteres","Elimina información redundante o secundaria al final","El mensaje de venta más importante debe ir primero"],
  },
  no_h1: {
    wordpress: ["En el editor de bloques (Gutenberg), el título de la entrada es el H1","Si el H1 no aparece, verifica que el tema no lo oculte en CSS","En Elementor: usa el widget 'Heading' con etiqueta H1 explícitamente","Cada página debe tener exactamente un H1 con la keyword principal"],
    shopify:   ["El nombre del producto/página en Shopify suele ser el H1 automáticamente","Si falta, edita la plantilla Liquid del tema: busca {{ page.title }}","Asegúrate de que esté dentro de etiquetas <h1>{{ page.title }}</h1>","Guarda y verifica con Ctrl+U en la página publicada"],
    next:      ["En tu componente de página, el encabezado principal debe ser <h1>","Asegúrate de que solo hay un <h1> por página","Incluye la keyword principal de la página en el texto del H1","Verifica en DevTools → Elements que el H1 está en el DOM"],
    generic:   ["En el HTML de la página, asegúrate de tener exactamente un <h1>","El H1 debe ser el título principal más visible de la página","Incluye la keyword principal: <h1>Tu keyword principal aquí</h1>","Verifica con Ctrl+U que el <h1> existe en el código fuente"],
  },
  multiple_h1: {
    wordpress: ["En el editor de bloques, revisa todos los widgets 'Heading'","Cambia los H1 adicionales a H2 haciendo clic en el bloque → cambiar nivel","En Elementor: selecciona cada widget Heading y verifica la etiqueta HTML","Solo el título principal de la página debe ser H1"],
    generic:   ["Busca todas las etiquetas <h1> en el HTML con Ctrl+U","Solo una debe ser H1 — el resto cámbialas a <h2> o <h3>","El H1 principal es el título más importante de la página","Herramientas como Screaming Frog pueden identificar H1 duplicados"],
  },
  no_canonical: {
    wordpress: ["Con Yoast SEO o Rank Math: la URL canónica se genera automáticamente","Verifica en Yoast → Avanzado que el campo Canonical URL es correcto","Para páginas con parámetros UTM, asegúrate de que apunten a la URL limpia","Usa Chrome DevTools → Elements para buscar <link rel='canonical'>"],
    shopify:   ["Shopify genera el canonical automáticamente en la mayoría de páginas","Si falta, puede ser un problema del tema — revisa theme.liquid","Busca canonical en el archivo layout/theme.liquid del tema","Si usas una app SEO, verifica que no esté bloqueando el canonical"],
    next:      ["En el Head agrega: <link rel='canonical' href={canonicalUrl} />","Para App Router: export const metadata = { alternates: { canonical: '/' } }","Genera la URL canónica dinámicamente según la ruta actual","Asegúrate de que incluye el dominio completo (https://...)"],
    generic:   ["En el <head> agrega: <link rel='canonical' href='https://tudominio.com/pagina/'>","La URL canónica debe ser la versión preferida de la página","Si tienes versiones www y sin www, elige una y úsala siempre","Redirige la otra versión con un 301 al dominio canónico"],
  },
  no_https: {
    generic:   ["Contacta a tu proveedor de hosting para activar SSL/TLS gratuito (Let's Encrypt)","En cPanel: busca 'SSL/TLS' o 'Let's Encrypt' y activa el certificado","Configura redirecciones 301 de http:// a https:// en tu .htaccess o servidor","Después del cambio, actualiza la URL en Google Search Console"],
  },
  no_og_image: {
    wordpress: ["Con Yoast SEO: en la página, ve a 'Social' → 'Facebook' → sube la imagen","Tamaño ideal: 1200x630 píxeles en JPG o PNG","Con Rank Math: ve a la pestaña 'Social' del editor y sube la imagen OG","Verifica con Facebook Sharing Debugger: developers.facebook.com/tools/debug"],
    shopify:   ["Las imágenes de producto se usan automáticamente como og:image en Shopify","Para páginas CMS, edita el tema en theme.liquid y agrega la meta og:image","Asegúrate de que la imagen principal del producto tiene 1200x630px aprox","Usa la app 'SEO Manager' para gestionar og:image fácilmente"],
    next:      ["En el Head agrega: <meta property='og:image' content={imageUrl} />","Para App Router: metadata.openGraph = { images: [{ url: '...' }] }","Usa una imagen de 1200x630px alojada en tu dominio o CDN","Verifica con opengraph.xyz que se muestra correctamente"],
    generic:   ["En el <head> agrega: <meta property='og:image' content='https://tu-imagen.jpg'>","Usa una imagen de 1200x630 píxeles en JPG o PNG","La imagen debe ser accesible públicamente (no detrás de login)","Verifica con developers.facebook.com/tools/debug"],
  },
  no_schema: {
    wordpress: ["Instala el plugin 'Schema & Structured Data for WP & AMP' (gratuito)","O configura Schema en Rank Math: ve a Rank Math → Schema","Elige el tipo según tu negocio: LocalBusiness, Article, Product, etc.","Verifica con Google Rich Results Test: search.google.com/test/rich-results"],
    shopify:   ["Shopify genera Schema de Product automáticamente en páginas de producto","Para Schema adicional, usa la app 'JSON-LD for SEO' en la App Store","Para el tema, edita snippets/structured-data.liquid si existe","Verifica con Google Rich Results Test"],
    next:      ["Crea un componente JsonLd.tsx que renderice <script type='application/ld+json'>","Genera el objeto JSON-LD según el tipo: Article, Product, LocalBusiness...","Inyéctalo en el Head de cada página según su tipo de contenido","Usa schema.org como referencia para la estructura correcta"],
    generic:   ["En el <head>, agrega un <script type='application/ld+json'>","Genera el JSON-LD en technicalseo.com/tools/schema-markup-generator","Elige el tipo según tu página: LocalBusiness, Article, Product...","Verifica con search.google.com/test/rich-results"],
  },
  imgs_no_alt: {
    wordpress: ["En el panel admin, ve a Medios → Biblioteca de medios","Selecciona cada imagen sin alt y escribe el texto alternativo en el campo 'Texto alternativo'","En el editor de bloques: haz clic en la imagen → panel lateral → Texto alternativo","Describe brevemente lo que muestra la imagen incluyendo keyword si es relevante"],
    shopify:   ["En Shopify Admin, ve a Catálogo → Productos","Para cada imagen de producto, haz clic en los tres puntos → Editar alt text","Describe la imagen de forma concisa con keyword si aplica","Las imágenes de secciones del tema se editan en el Personalizador"],
    next:      ["En cada componente <Image> de Next.js, el prop 'alt' es obligatorio","Agrega alt descriptivo: <Image src='...' alt='Descripción de la imagen' />","Usa el linter next/image para detectar imágenes sin alt automáticamente","Evita alt='image' o alt='' — describe el contenido real de la imagen"],
    generic:   ["Busca todas las etiquetas <img> en tu HTML sin el atributo alt","Agrega alt='Descripción concisa' a cada una","Describe lo que muestra la imagen: quién, qué, dónde si es relevante","Las imágenes decorativas pueden usar alt='' (vacío, no omitido)"],
  },
};

function getSteps(recKey, platform) {
  const rec = STEPS[recKey];
  if (!rec) return null;
  return rec[platform] || rec["generic"] || null;
}

// ═══════════════════════════════════════════════════════
// I18N
// ═══════════════════════════════════════════════════════
const I18N = {
  es: {
    logo_sub:"by Conexión Digital MM",
    btn_dark_on:"Oscuro", btn_dark_off:"Claro",
    tab_resumen:"Resumen", tab_tech:"Tecnologias", tab_seo:"SEO",
    tab_schema:"Schema", tab_contenido:"Contenido", tab_links:"Links", tab_sol:"Soluciones",
    cta_title:"Auditar todo el sitio",
    cta_sub:"Valida meta tags, H1, schema y SEO en todas las paginas",
    loading:"Analizando pagina...",
    err_tab:"No se puede acceder a esta pestana.",
    err_url:"URL invalida.",
    err_sys:"Abre un sitio web normal para usar esta extension.",
    err_page:"No se pudo analizar esta pagina. Intenta recargar el sitio.",
    err_gen:"Error desconocido.",
    s_lbl:"Puntuacion SEO",
    s_excellent:"Excelente", s_good:"Buena base", s_improve:"Necesita mejoras", s_urgent:"Atencion urgente",
    stat_tech:"Tecnologias", stat_links:"Links", stat_schema:"Schema",
    leg_resumen:"Vista general: puntuacion SEO, tecnologias detectadas y alertas principales.",
    leg_tech:"Stack tecnologico: CMS, tema, plugins, frameworks, analytics, CDN y servidor.",
    leg_seo:"Meta tags, Open Graph y Twitter Card. Verde = correcto, amarillo = revisar, rojo = falta.",
    leg_schema:"Datos estructurados JSON-LD que le dicen a Google el tipo de contenido.",
    leg_contenido:"Estructura del contenido, imagenes y seguridad de la pagina.",
    leg_links:"Links internos y externos encontrados en la pagina actual.",
    leg_sol:"Pasos concretos para corregir los problemas, adaptados a la tecnologia detectada.",
    sec_alertas:"Alertas principales", sec_meta_basic:"Meta basicos", sec_og:"Open Graph",
    sec_tw:"Twitter Card", sec_schema_tipos:"Tipos detectados", sec_schema_code:"Codigo JSON-LD",
    sec_cont_page:"Contenido", sec_cont_img:"Imagenes y Seguridad", sec_links_list:"Lista de links",
    sec_rec:"Recomendaciones", sec_pri:"Prioridad de errores", sec_lang:"Idioma automatico",
    btn_pdf:"Generar PDF", btn_copy:"Copiar resumen",
    pdf_ok:"Reporte abierto — usa Ctrl+P para guardar.",
    copied:"Copiado!",
    ok:"OK", warn:"Revisar", missing:"Falta",
    lnk_int:"interno", lnk_ext:"externo",
    lnk_internos:"Internos", lnk_externos:"Externos", lnk_total:"Total",
    no_links:"No se encontraron links",
    h_title:"Ideal: 30-65 caracteres.", h_desc:"Ideal: 80-165 caracteres.",
    h_canonical:"Evita contenido duplicado.", h_robots:"Controla la indexacion.",
    h_h1:"Solo un H1 por pagina.", h_og_title:"Titulo al compartir.", h_og_desc:"Descripcion al compartir.",
    h_og_image:"Imagen al compartir (1200x630px).", h_og_url:"URL canonica para redes.",
    h_tw_card:"Tipo de tarjeta para Twitter/X.", h_tw_title:"Titulo para Twitter.", h_tw_desc:"Descripcion para Twitter.",
    not_found:"No encontrado",
    al_title_ok:"Title optimizado ({n} chars)", al_title_warn:"Title: {n} chars (ideal 30-65)", al_title_err:"Sin etiqueta title",
    al_desc_ok:"Meta description correcta ({n} chars)", al_desc_warn:"Description: {n} chars (ideal 80-165)", al_desc_err:"Sin meta description",
    al_h1_ok:"H1 unico presente", al_h1_warn:"{n} H1 detectados (debe ser uno)", al_h1_err:"Sin H1",
    al_canon_ok:"URL canonica definida", al_canon_warn:"Sin URL canonica",
    al_https_ok:"Sitio seguro HTTPS", al_https_err:"Sin HTTPS",
    al_schema_ok:"Schema: {types}", al_schema_warn:"Sin Schema markup",
    al_og_ok:"og:image presente", al_og_warn:"Sin og:image",
    al_alt_warn:"{n} imagen(es) sin alt", al_alt_ok:"Todas las imagenes tienen alt",
    chk_alt:"Imagenes sin alt", chk_webp:"Imagenes WebP", chk_lazy:"Lazy loading",
    chk_https:"HTTPS", chk_viewport:"Meta viewport", chk_favicon:"Favicon",
    chk_cookies:"Politica cookies", chk_privacy:"Politica privacidad",
    chk_active:"Activo", chk_no:"No detectado", chk_yes:"Si", chk_no2:"No",
    chk_h_alt:"Alt describe la imagen para Google.", chk_h_webp:"WebP carga mas rapido.",
    chk_h_lazy:"Mejora velocidad de carga.", chk_h_https:"Factor de ranking en Google.",
    chk_h_viewport:"Necesario para moviles.", chk_h_favicon:"Icono en la pestana.",
    chk_h_cookies:"Requerido por GDPR.", chk_h_privacy:"Explica el uso de datos.",
    cont_words:"Palabras", cont_words_h:"+300 para SEO",
    cont_h2:"H2", cont_h2_h:"Subtitulos principales",
    cont_h3:"H3", cont_h3_h:"Subtitulos secundarios",
    cont_imgs:"Imagenes", cont_imgs_h:"Total en la pagina",
    no_schema:"Sin Schema markup", no_schema_data:"Sin datos JSON-LD.", no_tech:"No se detectaron tecnologias.",
    no_issues:"Sin problemas criticos detectados.",
    pri_critical:"CRITICO", pri_high:"ALTO", pri_medium:"MEDIO", pri_low:"BAJO",
    lang_browser:"Idioma del navegador:", lang_current:"Idioma activo:",
    lang_desc:"El idioma se detecta automaticamente segun tu navegador. Puedes cambiarlo con el boton ES/EN.",
    tech_context_es:"Pasos adaptados para:",
    rec_titles: {
      no_title:"Agregar titulo <title>",
      title_short:"Optimizar el Title (corto)",
      title_long:"Acortar el Title (largo)",
      no_desc:"Agregar Meta Description",
      desc_short:"Meta Description muy corta",
      desc_long:"Meta Description muy larga",
      no_h1:"Agregar etiqueta H1",
      multiple_h1:"Multiples H1 detectados",
      no_canonical:"Agregar URL Canonica",
      no_https:"Migrar a HTTPS",
      no_og_image:"Agregar og:image",
      no_schema:"Implementar Schema Markup",
      imgs_no_alt:"Agregar alt a las imagenes",
    },
    pdf_score:"Puntuacion SEO", pdf_tech:"Tecnologias detectadas",
    pdf_alerts:"Alertas principales", pdf_seo:"SEO — Meta Tags",
    pdf_og:"Open Graph", pdf_tw:"Twitter Card", pdf_schema:"Schema Markup",
    pdf_cont:"Contenido y Seguridad", pdf_sol:"Recomendaciones de solucion",
    pdf_words:"Palabras", pdf_imgs:"Imagenes", pdf_https:"HTTPS",
    pdf_cookies:"Politica cookies", pdf_detected:"Detectada", pdf_not:"No detectada",
  },
  en: {
    logo_sub:"by Conexión Digital MM",
    btn_dark_on:"Dark", btn_dark_off:"Light",
    tab_resumen:"Summary", tab_tech:"Technologies", tab_seo:"SEO",
    tab_schema:"Schema", tab_contenido:"Content", tab_links:"Links", tab_sol:"Solutions",
    cta_title:"Audit entire site",
    cta_sub:"Validates meta tags, H1, schema and SEO on all pages",
    loading:"Analyzing page...",
    err_tab:"Cannot access this tab.",
    err_url:"Invalid URL.",
    err_sys:"Open a regular website to use this extension.",
    err_page:"Could not analyze this page. Try reloading the site.",
    err_gen:"Unknown error.",
    s_lbl:"SEO Score",
    s_excellent:"Excellent", s_good:"Good base", s_improve:"Needs improvement", s_urgent:"Urgent attention",
    stat_tech:"Technologies", stat_links:"Links", stat_schema:"Schema",
    leg_resumen:"Overview: SEO score, detected technologies and main alerts.",
    leg_tech:"Full tech stack: CMS, theme, plugins, frameworks, analytics, CDN and server.",
    leg_seo:"Meta tags, Open Graph and Twitter Card. Green = correct, yellow = review, red = missing.",
    leg_schema:"JSON-LD structured data that tells Google the content type.",
    leg_contenido:"Content structure, images and basic page security.",
    leg_links:"Internal and external links found on the current page.",
    leg_sol:"Step-by-step fixes adapted to the detected technology.",
    sec_alertas:"Main alerts", sec_meta_basic:"Basic meta", sec_og:"Open Graph",
    sec_tw:"Twitter Card", sec_schema_tipos:"Detected types", sec_schema_code:"JSON-LD Code",
    sec_cont_page:"Content", sec_cont_img:"Images & Security", sec_links_list:"Links list",
    sec_rec:"Recommendations", sec_pri:"Error priority", sec_lang:"Auto language",
    btn_pdf:"Generate PDF", btn_copy:"Copy summary",
    pdf_ok:"Report opened — use Ctrl+P to save.",
    copied:"Copied!",
    ok:"OK", warn:"Review", missing:"Missing",
    lnk_int:"internal", lnk_ext:"external",
    lnk_internos:"Internal", lnk_externos:"External", lnk_total:"Total",
    no_links:"No links found",
    h_title:"Ideal: 30-65 characters.", h_desc:"Ideal: 80-165 characters.",
    h_canonical:"Prevents duplicate content.", h_robots:"Controls indexing.",
    h_h1:"Only one H1 per page.", h_og_title:"Title when sharing.", h_og_desc:"Description when sharing.",
    h_og_image:"Image when sharing (1200x630px).", h_og_url:"Canonical URL for social.",
    h_tw_card:"Card type for Twitter/X.", h_tw_title:"Title for Twitter.", h_tw_desc:"Description for Twitter.",
    not_found:"Not found",
    al_title_ok:"Title optimized ({n} chars)", al_title_warn:"Title: {n} chars (ideal 30-65)", al_title_err:"No title tag",
    al_desc_ok:"Meta description correct ({n} chars)", al_desc_warn:"Description: {n} chars (ideal 80-165)", al_desc_err:"No meta description",
    al_h1_ok:"Single H1 present", al_h1_warn:"{n} H1 detected (should be one)", al_h1_err:"No H1",
    al_canon_ok:"Canonical URL defined", al_canon_warn:"No canonical URL",
    al_https_ok:"Secure HTTPS site", al_https_err:"No HTTPS",
    al_schema_ok:"Schema: {types}", al_schema_warn:"No Schema markup",
    al_og_ok:"og:image present", al_og_warn:"No og:image",
    al_alt_warn:"{n} image(s) without alt", al_alt_ok:"All images have alt",
    chk_alt:"Images without alt", chk_webp:"WebP images", chk_lazy:"Lazy loading",
    chk_https:"HTTPS", chk_viewport:"Meta viewport", chk_favicon:"Favicon",
    chk_cookies:"Cookie policy", chk_privacy:"Privacy policy",
    chk_active:"Active", chk_no:"Not detected", chk_yes:"Yes", chk_no2:"No",
    chk_h_alt:"Alt describes the image for Google.", chk_h_webp:"WebP loads faster.",
    chk_h_lazy:"Improves page load speed.", chk_h_https:"Google ranking factor.",
    chk_h_viewport:"Required for mobile.", chk_h_favicon:"Icon on browser tab.",
    chk_h_cookies:"Required by GDPR.", chk_h_privacy:"Explains data usage.",
    cont_words:"Words", cont_words_h:"+300 for SEO",
    cont_h2:"H2", cont_h2_h:"Main subheadings",
    cont_h3:"H3", cont_h3_h:"Secondary subheadings",
    cont_imgs:"Images", cont_imgs_h:"Total on page",
    no_schema:"No Schema markup", no_schema_data:"No JSON-LD data.", no_tech:"No technologies detected.",
    no_issues:"No critical issues detected.",
    pri_critical:"CRITICAL", pri_high:"HIGH", pri_medium:"MEDIUM", pri_low:"LOW",
    lang_browser:"Browser language:", lang_current:"Active language:",
    lang_desc:"Language is auto-detected from your browser. Change it with the ES/EN button.",
    tech_context_es:"Steps adapted for:",
    rec_titles: {
      no_title:"Add <title> tag",
      title_short:"Optimize Title (too short)",
      title_long:"Shorten Title (too long)",
      no_desc:"Add Meta Description",
      desc_short:"Meta Description too short",
      desc_long:"Meta Description too long",
      no_h1:"Add H1 tag",
      multiple_h1:"Multiple H1 detected",
      no_canonical:"Add Canonical URL",
      no_https:"Migrate to HTTPS",
      no_og_image:"Add og:image",
      no_schema:"Implement Schema Markup",
      imgs_no_alt:"Add alt to images",
    },
    pdf_score:"SEO Score", pdf_tech:"Detected technologies",
    pdf_alerts:"Main alerts", pdf_seo:"SEO — Meta Tags",
    pdf_og:"Open Graph", pdf_tw:"Twitter Card", pdf_schema:"Schema Markup",
    pdf_cont:"Content & Security", pdf_sol:"Solution recommendations",
    pdf_words:"Words", pdf_imgs:"Images", pdf_https:"HTTPS",
    pdf_cookies:"Cookie policy", pdf_detected:"Detected", pdf_not:"Not detected",
  }
};

// Pasos EN para las plataformas (resumen — igual que ES pero en inglés)
const STEPS_EN = {
  no_title: {
    wordpress:["Install Yoast SEO or Rank Math on your WordPress","In the page editor, scroll to the SEO plugin block","Write the title in 'SEO title' (30-65 chars) with your main keyword","Save and verify with Ctrl+U that <title> appears in the HTML"],
    shopify:  ["In Shopify Admin, go to Online Store → Pages or Products","Click the page and scroll to 'Edit website SEO'","Write the title in 'Page title' (30-65 characters)","Save and check in Search Preview"],
    next:     ["Use Next.js Head component or the Metadata API","Add <title>Your title</title> in the Head of each page","For App Router: export const metadata = { title: '...' }","Verify with next build and inspect the generated HTML"],
    react:    ["Install react-helmet or React Helmet Async","Import: import { Helmet } from 'react-helmet'","Add <Helmet><title>Title</title></Helmet> in each page component","Or use document.title inside a useEffect hook"],
    generic:  ["Locate the main HTML template of your site (e.g. index.html)","Inside <head>, add or edit: <title>Your title here</title>","Use 30-65 characters with the main keyword at the start","Upload changes to your server and verify with Ctrl+U"],
  },
  no_desc: {
    wordpress:["In Yoast SEO, scroll to the SEO block below the editor","Write the meta description (80-165 chars) in the description field","In Rank Math: go to 'Edit Snippet' tab and fill 'Description'","Include keyword and a clear call to action"],
    shopify:  ["In Shopify Admin, edit the page and scroll to 'Edit SEO'","Fill 'Meta description' with 80-165 characters","Describe the main benefit of the product or page","Include a call to action: 'Shop now', 'Learn more'..."],
    next:     ["In each page Head or metadata, add the meta description","Pages Router: <meta name='description' content='...' />","App Router: export const metadata = { description: '...' }","Use 80-165 chars with keyword + call to action"],
    generic:  ["In your HTML <head>, add: <meta name='description' content='...'>","Write 80-165 characters that invite clicks from Google","Include the main keyword and a call to action","Example: 'Free SEO analysis. Detect errors in seconds.'"],
  },
  no_h1: {
    wordpress:["In the block editor, the post title is the H1 automatically","If missing, check that the theme doesn't hide it in CSS","In Elementor: use the 'Heading' widget with H1 tag explicitly","Each page should have exactly one H1 with the main keyword"],
    next:     ["In your page component, the main heading must be <h1>","Make sure there is only one <h1> per page","Include the page's main keyword in the H1 text","Check in DevTools → Elements that H1 is in the DOM"],
    generic:  ["In the page HTML, make sure you have exactly one <h1>","H1 should be the most prominent title on the page","Include the main keyword: <h1>Your main keyword here</h1>","Verify with Ctrl+U that <h1> exists in the source code"],
  },
  no_og_image: {
    wordpress:["With Yoast SEO: in the page, go to 'Social' → 'Facebook' → upload image","Ideal size: 1200x630 pixels in JPG or PNG","With Rank Math: go to the 'Social' tab and upload the OG image","Verify with Facebook Sharing Debugger: developers.facebook.com/tools/debug"],
    next:     ["In Head: <meta property='og:image' content={imageUrl} />","App Router: metadata.openGraph = { images: [{ url: '...' }] }","Use a 1200x630px image hosted on your domain or CDN","Verify with opengraph.xyz that it shows correctly"],
    generic:  ["In <head> add: <meta property='og:image' content='https://your-image.jpg'>","Use a 1200x630 pixel image in JPG or PNG","Image must be publicly accessible (not behind login)","Verify with developers.facebook.com/tools/debug"],
  },
  no_schema: {
    wordpress:["Install 'Schema & Structured Data for WP & AMP' plugin (free)","Or configure Schema in Rank Math → Schema tab","Choose type based on your business: LocalBusiness, Article, Product...","Verify with Google Rich Results Test: search.google.com/test/rich-results"],
    next:     ["Create a JsonLd component rendering <script type='application/ld+json'>","Generate the JSON-LD object based on content type: Article, Product...","Inject it in each page's Head based on content type","Use schema.org as reference for the correct structure"],
    generic:  ["In <head>, add a <script type='application/ld+json'>","Generate JSON-LD at technicalseo.com/tools/schema-markup-generator","Choose the type for your page: LocalBusiness, Article, Product...","Verify with search.google.com/test/rich-results"],
  },
  imgs_no_alt: {
    wordpress:["In admin, go to Media → Media Library","Select each image without alt and write the alternative text","In block editor: click image → sidebar panel → Alternative text","Describe the image briefly including keyword if relevant"],
    next:     ["Every Next.js <Image> component requires the 'alt' prop","Add descriptive alt: <Image src='...' alt='Image description' />","Use the next/image linter to detect missing alt attributes","Avoid alt='image' — describe the actual content of the image"],
    generic:  ["Find all <img> tags in your HTML without an alt attribute","Add alt='Concise description' to each one","Describe who/what/where if relevant for the image","Decorative images can use alt='' (empty, not omitted)"],
  },
  no_https:{generic:["Contact your hosting provider to activate free SSL/TLS (Let's Encrypt)","In cPanel: find 'SSL/TLS' or 'Let's Encrypt' and activate the certificate","Configure 301 redirects from http:// to https:// in .htaccess or server config","After the change, update the URL in Google Search Console"]},
  no_canonical:{
    wordpress:["With Yoast SEO or Rank Math: canonical URL is generated automatically","Check in Yoast → Advanced that the Canonical URL field is correct","For pages with UTM parameters, make sure they point to the clean URL","Use Chrome DevTools → Elements to search for <link rel='canonical'>"],
    next:     ["In Head add: <link rel='canonical' href={canonicalUrl} />","App Router: export const metadata = { alternates: { canonical: '/' } }","Generate canonical URL dynamically based on current route","Make sure it includes the full domain (https://...)"],
    generic:  ["In <head> add: <link rel='canonical' href='https://yourdomain.com/page/'>","Canonical URL should be the preferred version of the page","If you have www and non-www versions, pick one and always use it","Redirect the other version with a 301 to the canonical domain"],
  },
  title_short:{generic:["Title has fewer than 30 characters","Expand it: main keyword + brand name or category","Aim for 50-60 characters for maximum impact in Google","Example: 'SEO Agency in NYC | Your Brand Name'"]},
  title_long:{generic:["Title exceeds 65 characters — Google will truncate it","Remove secondary words keeping main keywords at the start","Use SERPsim.com to preview how it will appear in Google","The most important keyword should be first"]},
  desc_short:{generic:["Meta description has fewer than 80 characters","Google may replace it with random text from the page","Expand it describing the main benefit for the user","Aim for 130-155 characters for better SERP performance"]},
  desc_long:{generic:["Meta description exceeds 165 characters — Google will truncate it","Keep the main message in the first 155 characters","Remove redundant or secondary information at the end","Most important sales message should come first"]},
  multiple_h1:{generic:["Find all <h1> tags in HTML with Ctrl+U","Only one should be H1 — change the rest to <h2> or <h3>","H1 should be the most important title on the page","Tools like Screaming Frog can identify duplicate H1s"]},
};

function getStepsI18n(recKey, platform) {
  if (currentLang === "en") {
    const src = STEPS_EN[recKey];
    if (src) return src[platform] || src["generic"] || null;
  }
  return getSteps(recKey, platform);
}

// ═══════════════════════════════════════════════════════
// TECH DESCRIPTIONS
// ═══════════════════════════════════════════════════════
const DESC_ES = {"WordPress":"CMS mas usado del mundo. Potencia el 43% de sitios web.","Shopify":"Plataforma de e-commerce todo en uno.","Wix":"Constructor de sitios web en la nube.","Squarespace":"Plataforma de diseno web con plantillas premium.","Webflow":"Constructor web visual que genera codigo limpio.","Drupal":"CMS robusto para gobiernos y grandes empresas.","Joomla":"CMS alternativa a WordPress.","Next.js":"Framework React para sitios rapidos con SSR.","Nuxt.js":"Framework Vue.js para apps y sitios estaticos.","Gatsby":"Generador de sitios estaticos basado en React.","React":"Libreria de Facebook para interfaces de usuario.","Vue.js":"Framework JavaScript progresivo.","Angular":"Framework de Google para aplicaciones web.","jQuery":"Libreria JavaScript clasica.","Bootstrap":"Framework CSS mas popular para diseno responsivo.","Tailwind CSS":"Framework CSS de utilidades.","Elementor":"Constructor visual de paginas para WordPress.","Hello Elementor":"Tema oficial de Elementor, ligero y optimizado.","Astra":"Tema WordPress ultraligero.","Divi":"Tema y constructor premium de Elegant Themes.","GeneratePress":"Tema WordPress ligero y personalizable.","OceanWP":"Tema WordPress multiproposito.","Kadence":"Tema WordPress con bloques Gutenberg.","Neve":"Tema WordPress rapido y minimalista.","Flatsome":"Tema WooCommerce premium.","PrestaShop":"E-commerce open source popular en LATAM.","Magento":"Plataforma e-commerce empresarial de Adobe.","WooCommerce":"Tienda virtual integrada en WordPress.","Yoast SEO":"Plugin SEO mas usado en WordPress.","Rank Math":"Plugin SEO moderno para WordPress.","WPForms":"Plugin de formularios para WordPress.","Contact Form 7":"Plugin de formularios gratuito.","Akismet":"Proteccion contra spam en WordPress.","ElementsKit":"Widgets adicionales para Elementor.","PixelYourSite":"Gestion de pixeles de seguimiento.","Moove GDPR":"Cumplimiento GDPR para WordPress.","Site Kit":"Plugin oficial de Google para WordPress.","Joinchat":"Boton de WhatsApp para WordPress.","WP Rocket":"Cache y optimizacion de velocidad.","Wordfence":"Seguridad y firewall para WordPress.","CookieYes":"Gestion de consentimiento de cookies.","Google Analytics":"Herramienta de Google para medir visitas.","Google Tag Manager":"Gestor de etiquetas sin tocar el codigo.","Hotjar":"Mapas de calor y grabaciones de sesion.","Facebook Pixel":"Seguimiento de conversiones de Meta.","DoubleClick Floodlight":"Seguimiento de conversiones Google Marketing.","Microsoft Clarity":"Mapas de calor gratuitos de Microsoft.","Crisp Chat":"Chat en vivo con CRM.","Intercom":"Mensajeria y soporte al cliente.","Tawk.to":"Chat en vivo gratuito.","HubSpot":"CRM y plataforma de marketing.","Mailchimp":"Email marketing y automatizacion.","Mixpanel":"Analisis de comportamiento de usuarios.","TikTok Pixel":"Seguimiento de conversiones de TikTok.","WhatsApp Business":"Contacto directo por WhatsApp.","Cloudflare":"CDN y seguridad web lider mundial.","Netlify":"Hosting para sitios estaticos.","Vercel":"Plataforma de deploy para Next.js.","AWS":"Amazon Web Services, cloud lider.","GitHub Pages":"Hosting gratuito de GitHub.","Firebase":"Plataforma de Google para apps.","WP Engine":"Hosting administrado para WordPress.","Hostinger":"Hosting economico en Latinoamerica.","LiteSpeed":"Servidor web de alto rendimiento.","cdnjs":"CDN de Cloudflare para librerias JS.","jsDelivr":"CDN para librerias open source.","Google Font API":"Servicio de Google para fuentes web.","Font Awesome":"Libreria de iconos vectoriales.","PHP":"Lenguaje de programacion servidor.","MySQL":"Base de datos relacional.","RSS":"Sindicacion de contenido para blogs.","Swiper":"Libreria para sliders tactiles.","GSAP":"Animaciones JavaScript de alto rendimiento.","Chart.js":"Libreria para graficos.","Material UI":"Componentes React de Material Design.","styled-components":"CSS en componentes React.","Emotion":"Libreria CSS-in-JS.","React Router":"Rutas en aplicaciones React.","Framer Motion":"Animaciones para React.","Backbone.js":"Framework JavaScript MVC.","jQuery UI":"Componentes UI para jQuery.","Moment.js":"Manejo de fechas en JavaScript.","TinyMCE":"Editor de texto enriquecido.","MediaElement.js":"Reproductor de audio y video.","Select2":"Menus desplegables mejorados."};
const DESC_EN = {"WordPress":"World's most used CMS. Powers 43% of websites.","Shopify":"All-in-one e-commerce platform.","Wix":"Cloud-based website builder.","Squarespace":"Web design platform with premium templates.","Webflow":"Visual web builder that generates clean code.","Drupal":"Robust CMS for governments and large enterprises.","Joomla":"CMS alternative to WordPress.","Next.js":"React framework for fast sites with SSR.","Nuxt.js":"Vue.js framework for apps and static sites.","Gatsby":"Static site generator based on React.","React":"Facebook's library for user interfaces.","Vue.js":"Progressive JavaScript framework.","Angular":"Google's framework for web applications.","jQuery":"Classic JavaScript library.","Bootstrap":"Most popular CSS framework for responsive design.","Tailwind CSS":"Utility-first CSS framework.","Elementor":"Visual page builder for WordPress.","Hello Elementor":"Official Elementor theme.","Astra":"Ultra-lightweight WordPress theme.","Divi":"Premium theme by Elegant Themes.","GeneratePress":"Light and customizable WordPress theme.","OceanWP":"Multi-purpose WordPress theme.","Kadence":"WordPress theme with Gutenberg blocks.","Neve":"Fast and minimalist WordPress theme.","Flatsome":"Premium WooCommerce theme.","PrestaShop":"Open source e-commerce for LATAM.","Magento":"Adobe enterprise e-commerce platform.","WooCommerce":"Virtual store for WordPress.","Yoast SEO":"Most used SEO plugin for WordPress.","Rank Math":"Modern SEO plugin for WordPress.","WPForms":"Form plugin for WordPress.","Contact Form 7":"Free form plugin.","Akismet":"Spam protection for WordPress.","ElementsKit":"Extra widgets for Elementor.","PixelYourSite":"Pixel tracking management.","Moove GDPR":"GDPR compliance for WordPress.","Site Kit":"Google's official WordPress plugin.","Joinchat":"WhatsApp button for WordPress.","WP Rocket":"Cache and speed optimization.","Wordfence":"Security and firewall for WordPress.","CookieYes":"Cookie consent management.","Google Analytics":"Google's traffic measurement tool.","Google Tag Manager":"Tag manager without code changes.","Hotjar":"Heatmaps and session recordings.","Facebook Pixel":"Meta conversion tracking.","DoubleClick Floodlight":"Google Marketing conversion tracking.","Microsoft Clarity":"Free heatmaps by Microsoft.","Crisp Chat":"Live chat with CRM.","Intercom":"Messaging and customer support.","Tawk.to":"Free live chat.","HubSpot":"CRM and marketing platform.","Mailchimp":"Email marketing and automation.","Mixpanel":"User behavior analytics.","TikTok Pixel":"TikTok conversion tracking.","WhatsApp Business":"Direct WhatsApp contact.","Cloudflare":"World's leading CDN and web security.","Netlify":"Hosting for static sites.","Vercel":"Deploy platform for Next.js.","AWS":"Amazon Web Services, leading cloud.","GitHub Pages":"Free hosting from GitHub.","Firebase":"Google's app platform.","WP Engine":"Managed hosting for WordPress.","Hostinger":"Affordable hosting in Latin America.","LiteSpeed":"High-performance web server.","cdnjs":"Cloudflare CDN for JS libraries.","jsDelivr":"CDN for open source libraries.","Google Font API":"Google's web font service.","Font Awesome":"Vector icon library.","PHP":"Server-side programming language.","MySQL":"Relational database.","RSS":"Content syndication.","Swiper":"Touch slider library.","GSAP":"High-performance animations.","Chart.js":"Charts and visualization.","Material UI":"React Material Design components.","styled-components":"CSS in React components.","Emotion":"CSS-in-JS library.","React Router":"React routing.","Framer Motion":"React animations.","Backbone.js":"JavaScript MVC framework.","jQuery UI":"jQuery UI components.","Moment.js":"Date handling in JavaScript.","TinyMCE":"Rich text editor.","MediaElement.js":"Audio and video player.","Select2":"Enhanced dropdown menus."};
function tDesc(name){ return currentLang==="en"?(DESC_EN[name]||""):(DESC_ES[name]||""); }

const SECS=[
  {key:"cms",        label_es:"CMS & E-commerce",      label_en:"CMS & E-commerce",      color:"#2563EB"},
  {key:"tema",       label_es:"Tema de WordPress",      label_en:"WordPress Theme",        color:"#7C3AED"},
  {key:"plugins",    label_es:"Plugins de WordPress",   label_en:"WordPress Plugins",      color:"#9333EA"},
  {key:"frameworks", label_es:"Frameworks JavaScript",  label_en:"JavaScript Frameworks",  color:"#0891B2"},
  {key:"libs",       label_es:"Librerias JavaScript",   label_en:"JavaScript Libraries",   color:"#0D9488"},
  {key:"ui",         label_es:"CSS / UI Frameworks",    label_en:"CSS / UI Frameworks",    color:"#059669"},
  {key:"analytics",  label_es:"Analytics & Marketing",  label_en:"Analytics & Marketing",  color:"#16A34A"},
  {key:"cdn",        label_es:"CDN",                    label_en:"CDN",                    color:"#CA8A04"},
  {key:"fonts",      label_es:"Tipografia",             label_en:"Typography",             color:"#EA580C"},
  {key:"server",     label_es:"Servidor & Hosting",     label_en:"Server & Hosting",       color:"#DC2626"},
  {key:"misc",       label_es:"Miscelanea",             label_en:"Miscellaneous",          color:"#6B7280"},
];
function secLabel(s){ return currentLang==="en"?s.label_en:s.label_es; }

// ═══════════════════════════════════════════════════════
// IDIOMA
// ═══════════════════════════════════════════════════════
function detectLang(){
  try{ const s=localStorage.getItem("wa_lang"); if(s==="es"||s==="en") return s; }catch(e){}
  return (navigator.language||"es").toLowerCase().startsWith("es")?"es":"en";
}
let currentLang=detectLang();
function T(k){ return (I18N[currentLang]&&I18N[currentLang][k])||I18N.es[k]||k; }
function setLang(lang){
  currentLang=lang;
  try{ localStorage.setItem("wa_lang",lang); }catch(e){}
  applyLang();
  if(G&&G.score!==undefined){ G=calcScore(G._raw||G); render(G); }
}
function applyLang(){
  const sub=document.getElementById("logo-sub"); if(sub) sub.textContent=T("logo_sub");
  const bl=document.getElementById("btn-lang"); if(bl) bl.textContent=currentLang==="es"?"EN":"ES";
  const dl=document.getElementById("dark_label");
  if(dl) dl.textContent=document.documentElement.getAttribute("data-theme")==="dark"?T("btn_dark_off"):T("btn_dark_on");
  const tabMap={resumen:"tab_resumen",tech:"tab_tech",seo:"tab_seo",schema:"tab_schema",contenido:"tab_contenido",links:"tab_links",soluciones:"tab_sol"};
  Object.keys(tabMap).forEach(id=>{
    const el=document.getElementById("tab-"+id);
    if(el){ const dot=el.querySelector(".tab-dot"); el.textContent=T(tabMap[id]); if(dot) el.appendChild(dot); }
  });
  const ct=document.getElementById("cta-title"); if(ct) ct.textContent=T("cta_title");
  const cs=document.getElementById("cta-sub"); if(cs) cs.textContent=T("cta_sub");
  const pt=document.getElementById("btn-pdf-txt"); if(pt) pt.textContent=T("btn_pdf");
  const cpt=document.getElementById("btn-copy-txt"); if(cpt) cpt.textContent=T("btn_copy");
  const pot=document.getElementById("pdf-ok-txt"); if(pot) pot.textContent=T("pdf_ok");
  const sl=document.getElementById("s-lbl"); if(sl) sl.textContent=T("s_lbl");
  ["resumen","tech","seo","schema","contenido","links","sol"].forEach(id=>{
    const el=document.getElementById("leg-"+id); if(el) el.textContent=T("leg_"+id);
  });
  const sMap={"sec-meta-basic":"sec_meta_basic","sec-og":"sec_og","sec-tw":"sec_tw","sec-schema-tipos":"sec_schema_tipos","sec-schema-code":"sec_schema_code","sec-cont-page":"sec_cont_page","sec-cont-img":"sec_cont_img","sec-links-list":"sec_links_list"};
  Object.keys(sMap).forEach(id=>{ const el=document.getElementById(id); if(el) el.textContent=T(sMap[id]); });
}

// ═══════════════════════════════════════════════════════
// BADGE EN EL ICONO
// ═══════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════
// INIT
// ═══════════════════════════════════════════════════════
document.addEventListener("DOMContentLoaded",()=>{
  document.getElementById("btn-dark").addEventListener("click",toggleDark);
  document.getElementById("btn-lang").addEventListener("click",()=>setLang(currentLang==="es"?"en":"es"));
  document.getElementById("btn-pdf").addEventListener("click",generarPDF);
  document.getElementById("btn-copy").addEventListener("click",copiar);
  document.getElementById("btn-site-audit").addEventListener("click",abrirSiteAudit);
  document.querySelectorAll(".tab[data-tab]").forEach(t=>{
    t.addEventListener("click",()=>switchTab(t.getAttribute("data-tab")));
  });
  applyLang();

  chrome.tabs.query({active:true,currentWindow:true},(tabs)=>{
    const tab=tabs[0];
    if(!tab||!tab.id){showErr(T("err_tab"));return;}
    let u;
    try{u=new URL(tab.url);}catch(e){showErr(T("err_url"));return;}
    if(["chrome:","chrome-extension:","about:"].includes(u.protocol)){showErr(T("err_sys"));return;}
    CURRENT_TAB_URL=tab.url;
    document.getElementById("loading_txt").textContent=T("loading").replace("pagina",u.hostname).replace("page",u.hostname);

    // Intentar usar el cache del background worker primero (carga instantánea)
    chrome.storage.session.get("wa_result_" + tab.id, (stored) => {
      const cached = stored["wa_result_" + tab.id];
      if (cached && cached.data && (Date.now() - cached.ts) < 30000) {
        // Cache fresco — mostrar en menos de 100ms
        processResult(cached.data, tab.id);
      } else {
        // Sin cache o expirado — analizar directamente
        analyzeTab(tab.id);
      }
    });
  });
});

function showErr(msg){
  document.getElementById("loading").style.display="none";
  const e=document.getElementById("err_box");e.textContent=msg;e.style.display="block";
}

function processResult(rawData, tabId){
  rawData._raw=rawData;
  DETECTED_PLATFORM=detectPlatform(rawData);
  G=calcScore(rawData);
  render(G);
  const count=G.activeRecs?G.activeRecs.length:0;
  if(count>0){
    chrome.action.setBadgeText({text:count>99?"99+":String(count),tabId:tabId});
    chrome.action.setBadgeBackgroundColor({color:"#B91C1C",tabId:tabId});
  } else {
    chrome.action.setBadgeText({text:"",tabId:tabId});
  }
  document.getElementById("loading").style.display="none";
  document.getElementById("main").style.display="block";
}

function analyzeTab(tabId){
  chrome.scripting.executeScript({target:{tabId:tabId},files:["content.js"]},()=>{
    if(chrome.runtime.lastError){showErr(T("err_page"));return;}
    chrome.tabs.sendMessage(tabId,{action:"analyze"},(res)=>{
      if(chrome.runtime.lastError||!res){showErr(T("err_page"));return;}
      if(!res.success){showErr(T("err_gen"));return;}
      processResult(res.data, tabId);
    });
  });
}
function abrirSiteAudit(){
  if(!CURRENT_TAB_URL)return;
  const url=chrome.runtime.getURL("results.html")+"?url="+encodeURIComponent(CURRENT_TAB_URL);
  chrome.tabs.create({url:url});window.close();
}
function toggleDark(){
  const html=document.documentElement;
  const dark=html.getAttribute("data-theme")==="dark";
  html.setAttribute("data-theme",dark?"light":"dark");
  document.getElementById("dark_label").textContent=dark?T("btn_dark_on"):T("btn_dark_off");
  document.getElementById("dark_icon").innerHTML=dark
    ?'<path stroke-linecap="round" stroke-linejoin="round" d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/>'
    :'<circle cx="12" cy="12" r="5"/><path stroke-linecap="round" d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>';
}
function switchTab(id){
  document.querySelectorAll(".tab").forEach(t=>t.classList.remove("on"));
  document.querySelectorAll(".panel").forEach(p=>p.classList.remove("on"));
  const t=document.querySelector('.tab[data-tab="'+id+'"]');if(t)t.classList.add("on");
  const p=document.getElementById("p-"+id);if(p)p.classList.add("on");
}

// ═══════════════════════════════════════════════════════
// SCORE + ALERTS
// ═══════════════════════════════════════════════════════
function calcScore(d){
  const ls=(v,a,b)=>!v?"err":(v.length<a||v.length>b)?"warn":"ok";
  let sc=0;
  if(d.title&&d.title.length>=30&&d.title.length<=65)sc+=18;else if(d.title)sc+=9;
  if(d.desc&&d.desc.length>=80&&d.desc.length<=165)sc+=15;else if(d.desc)sc+=7;
  if(d.h1s&&d.h1s.length===1)sc+=12;else if(d.h1s&&d.h1s.length>0)sc+=6;
  if(d.canonical)sc+=8;
  if(!d.robots||!d.robots.includes("noindex"))sc+=5;
  if(d.og_title)sc+=5;if(d.og_desc)sc+=4;if(d.og_image)sc+=5;if(d.og_url)sc+=2;
  if(d.tw_card)sc+=4;if(d.tw_title)sc+=3;if(d.tw_desc)sc+=3;
  if(d.schemaTypes&&d.schemaTypes.length)sc+=12;
  if(d.security&&d.security.isHttps)sc+=4;

  const tl=d.title?d.title.length:0,dl=d.desc?d.desc.length:0;
  const al=[];
  if(d.title&&tl>=30&&tl<=65)al.push({m:T("al_title_ok").replace("{n}",tl),t:"ok"});
  else if(d.title)al.push({m:T("al_title_warn").replace("{n}",tl),t:"warn"});
  else al.push({m:T("al_title_err"),t:"err"});
  if(d.desc&&dl>=80&&dl<=165)al.push({m:T("al_desc_ok").replace("{n}",dl),t:"ok"});
  else if(d.desc)al.push({m:T("al_desc_warn").replace("{n}",dl),t:"warn"});
  else al.push({m:T("al_desc_err"),t:"err"});
  if(d.h1s&&d.h1s.length===1)al.push({m:T("al_h1_ok"),t:"ok"});
  else if(d.h1s&&d.h1s.length>1)al.push({m:T("al_h1_warn").replace("{n}",d.h1s.length),t:"warn"});
  else al.push({m:T("al_h1_err"),t:"err"});
  d.canonical?al.push({m:T("al_canon_ok"),t:"ok"}):al.push({m:T("al_canon_warn"),t:"warn"});
  d.security&&d.security.isHttps?al.push({m:T("al_https_ok"),t:"ok"}):al.push({m:T("al_https_err"),t:"err"});
  d.schemaTypes&&d.schemaTypes.length?al.push({m:T("al_schema_ok").replace("{types}",d.schemaTypes.slice(0,2).join(", ")),t:"ok"}):al.push({m:T("al_schema_warn"),t:"warn"});
  d.og_image?al.push({m:T("al_og_ok"),t:"ok"}):al.push({m:T("al_og_warn"),t:"warn"});
  if(d.images&&d.images.sinAlt>0)al.push({m:T("al_alt_warn").replace("{n}",d.images.sinAlt),t:"warn"});
  else if(d.images&&d.images.total>0)al.push({m:T("al_alt_ok"),t:"ok"});

  const nf=T("not_found");
  const seo={
    title:    {v:d.title||nf,    l:tl, s:d.title?ls(d.title,30,65):"err",  h:T("h_title")},
    desc:     {v:d.desc||nf,     l:dl, s:d.desc?ls(d.desc,80,165):"err",   h:T("h_desc")},
    canonical:{v:d.canonical||nf,      s:d.canonical?"ok":"warn",           h:T("h_canonical")},
    robots:   {v:d.robots||"index, follow", s:d.robots?(d.robots.includes("noindex")?"warn":"ok"):"ok", h:T("h_robots")},
    h1:       {v:d.h1s&&d.h1s[0]||nf,  s:d.h1s&&d.h1s.length===1?"ok":d.h1s&&d.h1s.length>1?"warn":"err", h:T("h_h1")},
    og_title: {v:d.og_title||nf, s:d.og_title?"ok":"warn", h:T("h_og_title")},
    og_desc:  {v:d.og_desc||nf,  s:d.og_desc?"ok":"warn",  h:T("h_og_desc")},
    og_image: {v:d.og_image||nf, s:d.og_image?"ok":"warn", h:T("h_og_image")},
    og_url:   {v:d.og_url||nf,   s:d.og_url?"ok":"warn",   h:T("h_og_url")},
    tw_card:  {v:d.tw_card||nf,  s:d.tw_card?"ok":"warn",  h:T("h_tw_card")},
    tw_title: {v:d.tw_title||nf, s:d.tw_title?"ok":"warn", h:T("h_tw_title")},
    tw_desc:  {v:d.tw_desc||nf,  s:d.tw_desc?"ok":"warn",  h:T("h_tw_desc")},
  };
  const activeRecs=buildRecs(d);
  return{...d,_raw:d,score:Math.min(100,sc),alerts:al,seo,activeRecs};
}

function buildRecs(d){
  const r=[];
  if(!d.title)r.push("no_title");
  else if(d.title.length<30)r.push("title_short");
  else if(d.title.length>65)r.push("title_long");
  if(!d.desc)r.push("no_desc");
  else if(d.desc.length<80)r.push("desc_short");
  else if(d.desc.length>165)r.push("desc_long");
  if(!d.h1s||d.h1s.length===0)r.push("no_h1");
  else if(d.h1s.length>1)r.push("multiple_h1");
  if(!d.canonical)r.push("no_canonical");
  if(!d.security||!d.security.isHttps)r.push("no_https");
  if(!d.og_image)r.push("no_og_image");
  if(!d.schemaTypes||!d.schemaTypes.length)r.push("no_schema");
  if(d.images&&d.images.sinAlt>0)r.push("imgs_no_alt");
  return r;
}

const REC_PRIORITY={no_title:"critical",no_desc:"critical",no_h1:"critical",no_https:"critical",title_short:"high",multiple_h1:"high",imgs_no_alt:"high",title_long:"medium",desc_short:"medium",no_canonical:"medium",no_og_image:"medium",no_schema:"medium",desc_long:"low"};
const PRI_ORDER={critical:0,high:1,medium:2,low:3};

// ═══════════════════════════════════════════════════════
// RENDER
// ═══════════════════════════════════════════════════════
function render(d){
  const s=d.score;
  const col=s>=80?"#0A5C3A":s>=50?"#92400E":"#B91C1C";
  const circ=2*Math.PI*26;
  document.getElementById("snum").textContent=s;
  document.getElementById("snum").style.color=col;
  document.getElementById("sdesc").textContent=s>=80?T("s_excellent"):s>=60?T("s_good"):s>=40?T("s_improve"):T("s_urgent");
  const ring=document.getElementById("ring");
  ring.style.strokeDashoffset=circ*(1-s/100);ring.style.stroke=col;
  try{document.getElementById("surl").textContent=new URL(d.pageUrl).hostname;}catch(e){}

  const t=d.technologies;
  const all=[...t.cms,...t.tema,...t.plugins,...t.frameworks,...t.libs,...t.ui,...t.analytics,...t.cdn,...t.fonts,...t.server,...t.misc];
  document.getElementById("stats").innerHTML=mkStat(all.length,T("stat_tech"))+mkStat(d.links.length,T("stat_links"))+mkStat(d.schemaTypes.length,T("stat_schema"));

  applyLang();

  document.getElementById("alerts").innerHTML=d.alerts.map(a=>
    '<div class="ai"><div class="ai-icon '+(a.t==="ok"?"ic-ok":a.t==="warn"?"ic-warn":"ic-err")+'">'+(a.t==="ok"?"✓":a.t==="warn"?"!":"✗")+'</div><div class="ai-msg">'+esc(a.m)+'</div></div>'
  ).join("");

  let techHtml="";
  SECS.forEach(sec=>{
    const items=t[sec.key]||[];if(!items.length)return;
    techHtml+='<div class="sec">'+secLabel(sec)+'</div>';
    techHtml+=items.map(i=>'<div class="tc"><div class="tc-dot" style="background:'+sec.color+'"></div><div><div style="display:flex;align-items:center;flex-wrap:wrap;gap:3px"><span class="tc-name">'+esc(i.name)+'</span>'+(i.version?'<span class="tc-ver">v'+esc(i.version)+'</span>':'')+' <span class="tc-conf">'+esc(i.confidence)+'</span></div>'+(tDesc(i.name)?'<div class="tc-desc">'+esc(tDesc(i.name))+'</div>':'')+'</div></div>').join("");
  });
  document.getElementById("tech").innerHTML=techHtml||'<p style="font-size:13px;color:var(--ink3);padding:10px 0">'+T("no_tech")+'</p>';

<<<<<<< HEAD
  // SEO básico — con detalle de H1s reales
  let h1DetailHtml = mkSR("Title",d.seo.title)+mkSR("Meta Description",d.seo.desc)+mkSR("Canonical",d.seo.canonical)+mkSR("Robots",d.seo.robots);
  // Mostrar H1: estado + lista de los H1 reales encontrados
  h1DetailHtml += mkSR("H1",d.seo.h1);
  if (d.headingsDetail && d.headingsDetail.h1 && d.headingsDetail.h1.length > 0) {
    const h1Color = d.headingsDetail.h1.length === 1 ? "var(--green)" : "var(--red)";
    h1DetailHtml += '<div style="margin:4px 0 8px;padding:8px 10px;background:var(--surface2);border-radius:8px;border:1px solid var(--border)">';
    h1DetailHtml += '<div style="font-size:10px;font-weight:700;color:var(--ink3);text-transform:uppercase;letter-spacing:.5px;margin-bottom:6px">'+(currentLang==="en"?"H1 found on page:":"H1 encontrados en la página:")+'</div>';
    d.headingsDetail.h1.forEach((item, idx) => {
      h1DetailHtml += '<div style="display:flex;align-items:flex-start;gap:6px;padding:4px 0;border-bottom:1px solid var(--border)">'+
        '<span style="background:'+h1Color+';color:#fff;border-radius:4px;padding:1px 6px;font-size:10px;font-weight:800;flex-shrink:0;margin-top:1px">#'+(idx+1)+'</span>'+
        '<span style="font-size:12px;color:var(--ink2);line-height:1.4;word-break:break-word">'+esc(item.text)+'</span>'+
        '<span style="font-size:10px;color:var(--ink3);flex-shrink:0;margin-left:auto">'+item.chars+' ch</span>'+
        '</div>';
    });
    h1DetailHtml += '</div>';
  }
  // H2 y H3 si hay más de 0
  if (d.headingsDetail && d.headingsDetail.h2 && d.headingsDetail.h2.length > 0) {
    h1DetailHtml += '<div style="margin-bottom:8px">';
    h1DetailHtml += '<div style="font-size:10px;font-weight:700;color:var(--ink3);text-transform:uppercase;letter-spacing:.5px;margin-bottom:5px">H2 ('+d.headingsDetail.h2.length+')</div>';
    d.headingsDetail.h2.slice(0,5).forEach(item => {
      h1DetailHtml += '<div style="font-size:11px;color:var(--ink2);padding:3px 0;border-bottom:1px solid var(--border);display:flex;gap:6px"><span style="color:var(--ink3);flex-shrink:0">H2</span><span style="word-break:break-word">'+esc(item.text)+(item.text.length===80?"…":"")+'</span></div>';
    });
    if (d.headingsDetail.h2.length > 5) h1DetailHtml += '<div style="font-size:11px;color:var(--ink3);padding:3px 0">... y '+(d.headingsDetail.h2.length-5)+' más</div>';
    h1DetailHtml += '</div>';
  }
  document.getElementById("seo-basic").innerHTML = h1DetailHtml;
=======
  document.getElementById("seo-basic").innerHTML=mkSR("Title",d.seo.title)+mkSR("Meta Description",d.seo.desc)+mkSR("Canonical",d.seo.canonical)+mkSR("Robots",d.seo.robots)+mkSR("H1",d.seo.h1);
>>>>>>> 9f98082cddfc4e8511121b1c76c97b44e7fcecfa
  document.getElementById("seo-og").innerHTML=mkSR("og:title",d.seo.og_title)+mkSR("og:description",d.seo.og_desc)+mkSR("og:image",d.seo.og_image)+mkSR("og:url",d.seo.og_url);
  document.getElementById("seo-tw").innerHTML=mkSR("twitter:card",d.seo.tw_card)+mkSR("twitter:title",d.seo.tw_title)+mkSR("twitter:description",d.seo.tw_desc);

  document.getElementById("sc-types").innerHTML=d.schemaTypes.length
    ?d.schemaTypes.map(tp=>'<span class="badge b-info">'+esc(tp)+'</span>').join("")
    :'<span style="font-size:13px;color:var(--ink3)">'+T("no_schema")+'</span>';
  document.getElementById("sc-code").textContent=d.schemaData.length
    ?JSON.stringify(d.schemaData.length===1?d.schemaData[0]:d.schemaData,null,2)
    :T("no_schema_data");

  document.getElementById("cont-grid").innerHTML=
    mkCBox(d.wordCount.toLocaleString(),T("cont_words"),T("cont_words_h"))+
    mkCBox(d.h2count,T("cont_h2"),T("cont_h2_h"))+
    mkCBox(d.h3count,T("cont_h3"),T("cont_h3_h"))+
    mkCBox(d.images.total,T("cont_imgs"),T("cont_imgs_h"));

  const checks=[
    {l:T("chk_alt"),     v:d.images.sinAlt+" img",                              s:d.images.sinAlt===0?"ok":"warn",    h:T("chk_h_alt")},
    {l:T("chk_webp"),    v:d.images.webp+" img",                                s:d.images.webp>0?"ok":"warn",        h:T("chk_h_webp")},
    {l:T("chk_lazy"),    v:d.images.lazy+" img",                                s:d.images.lazy>0?"ok":"warn",        h:T("chk_h_lazy")},
    {l:T("chk_https"),   v:d.security.isHttps?T("chk_active"):T("chk_no"),     s:d.security.isHttps?"ok":"err",      h:T("chk_h_https")},
    {l:T("chk_viewport"),v:d.security.hasViewport?T("chk_yes"):T("chk_no2"),   s:d.security.hasViewport?"ok":"warn", h:T("chk_h_viewport")},
    {l:T("chk_favicon"), v:d.security.hasFavicon?T("chk_yes"):T("chk_no2"),    s:d.security.hasFavicon?"ok":"warn",  h:T("chk_h_favicon")},
    {l:T("chk_cookies"), v:d.security.hasCookiePolicy?T("chk_yes"):T("chk_no2"),s:d.security.hasCookiePolicy?"ok":"warn",h:T("chk_h_cookies")},
    {l:T("chk_privacy"), v:d.security.hasPrivacy?T("chk_yes"):T("chk_no2"),    s:d.security.hasPrivacy?"ok":"warn",  h:T("chk_h_privacy")},
  ];
  document.getElementById("cont-checks").innerHTML=checks.map(c=>
    '<div class="sr"><div style="flex:1;min-width:0"><div class="sr-key">'+c.l+'</div><div class="sr-val">'+c.v+'</div><div class="sr-hint">'+c.h+'</div></div><span class="badge '+(c.s==="ok"?"b-ok":c.s==="warn"?"b-warn":"b-err")+'">'+(c.s==="ok"?T("ok"):c.s==="warn"?T("warn"):T("missing"))+'</span></div>'
<<<<<<< HEAD
  ).join("")
  // Mostrar lista de imágenes sin alt si las hay
  + (d.images.sinAlt > 0 && d.images.sinAltList && d.images.sinAltList.length > 0 ? (
    '<div style="margin-top:10px;padding:8px 10px;background:var(--warn-bg);border:1px solid var(--warn);border-radius:8px">' +
    '<div style="font-size:10px;font-weight:700;color:var(--warn);text-transform:uppercase;letter-spacing:.5px;margin-bottom:6px">'+(currentLang==="en"?"Images without alt text:":"Imágenes sin alt text:")+'</div>' +
    d.images.sinAltList.map(img =>
      '<div style="font-size:11px;color:var(--ink2);padding:3px 0;border-bottom:1px solid var(--border);font-family:monospace;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(img.src||"(sin src)")+'</div>'
    ).join("") +
    (d.images.sinAlt > d.images.sinAltList.length ? '<div style="font-size:11px;color:var(--warn);padding:4px 0">... y '+(d.images.sinAlt - d.images.sinAltList.length)+' más</div>' : "") +
    '</div>'
  ) : "");
=======
  ).join("");
>>>>>>> 9f98082cddfc4e8511121b1c76c97b44e7fcecfa

  const iL=d.links.filter(l=>l.type==="interno").length;
  const eL=d.links.filter(l=>l.type==="externo").length;
  document.getElementById("ls").innerHTML=
    '<div class="lb"><div class="lv" style="color:var(--accent)">'+iL+'</div><div class="ll">'+T("lnk_internos")+'</div></div>'+
    '<div class="lb"><div class="lv" style="color:var(--green)">'+eL+'</div><div class="ll">'+T("lnk_externos")+'</div></div>'+
    '<div class="lb"><div class="lv">'+d.links.length+'</div><div class="ll">'+T("lnk_total")+'</div></div>';
  document.getElementById("ll").innerHTML=d.links.slice(0,50).map(l=>
    '<div class="li"><span class="badge '+(l.type==="interno"?"b-gray":"b-info")+'">'+(l.type==="interno"?T("lnk_int"):T("lnk_ext"))+'</span><span class="li-url">'+esc(l.url)+'</span></div>'
  ).join("")||'<p style="font-size:13px;color:var(--ink3)">'+T("no_links")+'</p>';

  renderSoluciones(d);

  const tabSol=document.getElementById("tab-soluciones");
  if(tabSol){
    if(d.activeRecs&&d.activeRecs.length>0)tabSol.classList.add("has-issues");
    else tabSol.classList.remove("has-issues");
  }
}

// ═══════════════════════════════════════════════════════
// SOLUCIONES (pasos adaptados por plataforma)
// ═══════════════════════════════════════════════════════
function renderSoluciones(d){
  const priColors={
    critical:{bg:"var(--red-bg)",   color:"var(--red)",    label:T("pri_critical")},
    high:    {bg:"var(--warn-bg)",  color:"var(--warn)",   label:T("pri_high")},
    medium:  {bg:"var(--accent-bg)",color:"var(--accent)", label:T("pri_medium")},
    low:     {bg:"var(--surface2)", color:"var(--ink3)",   label:T("pri_low")},
  };
  const active=(d.activeRecs||[]).sort((a,b)=>PRI_ORDER[REC_PRIORITY[a]||"low"]-PRI_ORDER[REC_PRIORITY[b]||"low"]);

  // Mostrar plataforma detectada
  const ctx=document.getElementById("tech-context");
  const ctxTxt=document.getElementById("tech-context-txt");
  if(ctx&&ctxTxt){
    if(DETECTED_PLATFORM&&DETECTED_PLATFORM!=="generic"){
      ctxTxt.innerHTML=T("tech_context_es")+" <strong>"+platformLabel(DETECTED_PLATFORM)+"</strong>";
      ctx.style.display="flex";
    } else {
      ctxTxt.innerHTML=T("tech_context_es")+" <strong>"+platformLabel("generic")+"</strong>";
      ctx.style.display="flex";
    }
  }

  const noIssues='<div style="background:var(--green-bg);border:1px solid var(--green);border-radius:10px;padding:14px 16px;font-size:13px;color:var(--green);font-weight:600">'+T("no_issues")+'</div>';

  // 1. Recomendaciones con pasos adaptados
  document.getElementById("rec-list").innerHTML=active.length===0?noIssues:active.map((key,idx)=>{
    const pri=REC_PRIORITY[key]||"low";
    const pc=priColors[pri];
    const title=T("rec_titles")[key]||key;
    const steps=getStepsI18n(key,DETECTED_PLATFORM)||[];
    return'<div class="rec-card"><div class="rec-header"><span class="rec-num">'+(idx+1)+'</span><div class="rec-title-wrap"><span class="rec-title">'+esc(title)+'</span><span class="rec-badge" style="background:'+pc.bg+';color:'+pc.color+'">'+pc.label+'</span></div></div>'+(steps.length?'<ol class="rec-steps">'+steps.map(s=>'<li>'+esc(s)+'</li>').join("")+'</ol>':'')+'</div>';
  }).join("");

  // 2. Prioridad
  document.getElementById("pri-list").innerHTML=active.length===0?noIssues:(()=>{
    const byP={critical:[],high:[],medium:[],low:[]};
    active.forEach(k=>{byP[REC_PRIORITY[k]||"low"].push(k);});
    return["critical","high","medium","low"].map(pri=>{
      if(!byP[pri].length)return"";
      const pc=priColors[pri];
      return'<div class="pri-group"><div class="pri-label" style="background:'+pc.bg+';color:'+pc.color+'">'+pc.label+'</div>'+byP[pri].map(k=>'<div class="pri-item">'+esc(T("rec_titles")[k]||k)+'</div>').join("")+'</div>';
    }).join("");
  })();

  // 3. Idioma
  const navLang=navigator.language||"es";
  document.getElementById("lang-info").innerHTML=
    '<div class="lang-info-row"><span>'+T("lang_browser")+'</span><strong>'+navLang+'</strong></div>'+
    '<div class="lang-info-row"><span>'+T("lang_current")+'</span><strong>'+currentLang.toUpperCase()+'</strong></div>'+
    '<div class="lang-info-desc">'+T("lang_desc")+'</div>';
}

// ═══════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════
function mkStat(n,l){return'<div class="stat"><div class="sv">'+n+'</div><div class="sl">'+l+'</div></div>';}
function mkCBox(v,l,d){return'<div class="cb"><div class="cv">'+esc(String(v))+'</div><div class="cl">'+esc(l)+'</div><div class="cd">'+esc(d)+'</div></div>';}
function mkSR(label,data){
  if(!data)return"";
  const cls=data.s==="ok"?"b-ok":data.s==="warn"?"b-warn":"b-err";
  const txt=data.s==="ok"?T("ok"):data.s==="warn"?T("warn"):T("missing");
  const ch=typeof data.l==="number"&&data.l>0?" ("+data.l+" chars)":"";
  return'<div class="sr"><div style="flex:1;min-width:0"><div class="sr-key">'+esc(label)+'</div><div class="sr-val">'+esc(data.v||"—")+ch+'</div>'+(data.h?'<div class="sr-hint">'+esc(data.h)+'</div>':'')+'</div><span class="badge '+cls+'">'+txt+'</span></div>';
}
function esc(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");}

// ═══════════════════════════════════════════════════════
// PDF
// ═══════════════════════════════════════════════════════
function generarPDF(){
  if(!G||!G.seo)return;
  const locale=currentLang==="en"?"en-US":"es-PE";
  const fecha=new Date().toLocaleDateString(locale,{day:"2-digit",month:"long",year:"numeric"});
  let hostname="sitio";try{hostname=new URL(G.pageUrl).hostname;}catch(e){}
  const t=G.technologies;
  const allTech=[...t.cms,...t.tema,...t.plugins,...t.frameworks,...t.libs,...t.analytics,...t.cdn,...t.fonts,...t.server,...t.misc];
  const scoreColor=G.score>=80?"#0A5C3A":G.score>=50?"#92400E":"#B91C1C";
  const scoreDesc=G.score>=80?T("s_excellent"):G.score>=60?T("s_good"):G.score>=40?T("s_improve"):T("s_urgent");
  const priColors={critical:{bg:"#FEE2E2",color:"#B91C1C",label:T("pri_critical")},high:{bg:"#FEF3C7",color:"#92400E",label:T("pri_high")},medium:{bg:"#E8F0FF",color:"#2563EB",label:T("pri_medium")},low:{bg:"#F5F5F2",color:"#777",label:T("pri_low")}};
  const sRow=(label,data)=>{if(!data)return"";const bg=data.s==="ok"?"#D4EDDE":data.s==="warn"?"#FEF3C7":"#FEE2E2";const fc=data.s==="ok"?"#0A5C3A":data.s==="warn"?"#92400E":"#B91C1C";const txt=data.s==="ok"?T("ok"):data.s==="warn"?T("warn"):T("missing");const ch=typeof data.l==="number"&&data.l>0?" ("+data.l+" chars)":"";return`<tr><td style="padding:7px 10px;font-weight:600;font-size:12px;border-bottom:1px solid #E5E5E0;width:35%">${esc(label)}</td><td style="padding:7px 10px;font-size:11px;color:#555;border-bottom:1px solid #E5E5E0;word-break:break-all">${esc(data.v||"—")}${ch}</td><td style="padding:7px 10px;border-bottom:1px solid #E5E5E0;text-align:right"><span style="background:${bg};color:${fc};padding:2px 8px;border-radius:20px;font-size:10px;font-weight:700">${txt}</span></td></tr>`;};
  const alertRow=(a)=>{const bg=a.t==="ok"?"#D4EDDE":a.t==="warn"?"#FEF3C7":"#FEE2E2";const fc=a.t==="ok"?"#0A5C3A":a.t==="warn"?"#92400E":"#B91C1C";return`<tr><td style="padding:6px 10px;border-bottom:1px solid #E5E5E0;width:28px"><span style="background:${bg};color:${fc};width:18px;height:18px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:800">${a.t==="ok"?"✓":a.t==="warn"?"!":"✗"}</span></td><td style="padding:6px 10px;font-size:12px;color:#333;border-bottom:1px solid #E5E5E0">${esc(a.m)}</td></tr>`;};
  const techRow=(i,color)=>`<tr><td style="padding:5px 10px;border-bottom:1px solid #E5E5E0"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${color};margin-right:6px;vertical-align:middle"></span><span style="font-size:12px;font-weight:700;color:#111">${esc(i.name)}</span>${i.version?`<span style="font-size:10px;color:#2563EB;background:#E8F0FF;padding:1px 5px;border-radius:3px;margin-left:4px">v${esc(i.version)}</span>`:""}</td><td style="padding:5px 10px;font-size:11px;color:#666;border-bottom:1px solid #E5E5E0">${esc(tDesc(i.name)||"")}</td></tr>`;
  const active=(G.activeRecs||[]).sort((a,b)=>PRI_ORDER[REC_PRIORITY[a]||"low"]-PRI_ORDER[REC_PRIORITY[b]||"low"]);
  const recsRows=active.map((key,idx)=>{const pri=REC_PRIORITY[key]||"low";const pc=priColors[pri];const title=T("rec_titles")[key]||key;const steps=getStepsI18n(key,DETECTED_PLATFORM)||[];return`<tr><td style="padding:8px 10px;border-bottom:1px solid #E5E5E0;vertical-align:top;width:28px;font-size:13px;font-weight:800;color:#2563EB">${idx+1}</td><td style="padding:8px 10px;border-bottom:1px solid #E5E5E0;vertical-align:top"><div style="display:flex;align-items:center;gap:8px;margin-bottom:4px"><span style="font-size:12px;font-weight:700;color:#111">${esc(title)}</span><span style="background:${pc.bg};color:${pc.color};padding:1px 7px;border-radius:20px;font-size:10px;font-weight:700">${pc.label}</span></div>${steps.length?`<ol style="margin:0;padding-left:16px;font-size:11px;color:#555;line-height:1.6">${steps.map(s=>'<li>'+esc(s)+'</li>').join("")}</ol>`:""}</td></tr>`;}).join("");
  const html=`<!DOCTYPE html><html lang="${currentLang}"><head><meta charset="UTF-8"><title>${currentLang==="en"?"SEO Report":"Reporte SEO"} — ${esc(hostname)}</title><style>body{font-family:Arial,sans-serif;margin:0;padding:0;color:#111;background:#fff;font-size:13px}.page{max-width:800px;margin:0 auto;padding:30px}h2{font-size:14px;font-weight:700;color:#fff;background:#2563EB;padding:8px 12px;margin:20px 0 0;border-radius:6px 6px 0 0}table{width:100%;border-collapse:collapse;border:1px solid #E5E5E0;border-top:none;margin-bottom:4px}@media print{body{font-size:11px}.page{padding:15px}}</style></head><body><div class="page"><div style="background:#2563EB;border-radius:10px;padding:20px 24px;margin-bottom:20px;display:flex;justify-content:space-between;align-items:flex-start"><div><div style="font-size:22px;font-weight:800;color:#fff">WebAnalyzer Pro</div><div style="font-size:13px;color:#93C5FD;margin-top:4px">${esc(hostname)} — ${esc(platformLabel(DETECTED_PLATFORM))}</div></div><div style="text-align:right"><div style="font-size:12px;color:#93C5FD">${esc(fecha)}</div></div></div><div style="background:#F8F8F5;border:1px solid #E5E5E0;border-radius:10px;padding:16px 20px;margin-bottom:20px;display:flex;align-items:center;gap:20px"><div style="font-size:48px;font-weight:800;color:${scoreColor};line-height:1">${G.score}</div><div><div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.6px;color:#888;margin-bottom:4px">${T("pdf_score")} / 100</div><div style="font-size:15px;font-weight:700;color:${scoreColor}">${scoreDesc}</div></div></div><h2>${T("pdf_alerts")}</h2><table>${G.alerts.map(a=>alertRow(a)).join("")}</table>${recsRows?`<h2>${T("pdf_sol")} (${platformLabel(DETECTED_PLATFORM)})</h2><table>${recsRows}</table>`:""}<h2>${T("pdf_seo")}</h2><table>${sRow("Title",G.seo.title)}${sRow("Meta Description",G.seo.desc)}${sRow("H1",G.seo.h1)}${sRow("Canonical",G.seo.canonical)}${sRow("Robots",G.seo.robots)}</table><h2>${T("pdf_og")}</h2><table>${sRow("og:title",G.seo.og_title)}${sRow("og:description",G.seo.og_desc)}${sRow("og:image",G.seo.og_image)}${sRow("og:url",G.seo.og_url)}</table><h2>${T("pdf_tw")}</h2><table>${sRow("twitter:card",G.seo.tw_card)}${sRow("twitter:title",G.seo.tw_title)}${sRow("twitter:description",G.seo.tw_desc)}</table>${G.schemaTypes&&G.schemaTypes.length?`<h2>${T("pdf_schema")}</h2><table><tr><td style="padding:8px 12px;font-size:12px">${G.schemaTypes.map(s=>`<span style="background:#E8F0FF;color:#2563EB;padding:2px 8px;border-radius:20px;font-size:11px;font-weight:700;margin-right:4px">${esc(s)}</span>`).join("")}</td></tr></table>`:""}<h2>${T("pdf_tech")} (${allTech.length})</h2><table>${SECS.map(sec=>{const items=G.technologies[sec.key]||[];if(!items.length)return"";return items.map(i=>techRow(i,sec.color)).join("");}).join("")}</table><h2>${T("pdf_cont")}</h2><table><tr><td style="padding:7px 10px;font-weight:600;font-size:12px;border-bottom:1px solid #E5E5E0">${T("pdf_words")}</td><td style="padding:7px 10px;font-size:12px;border-bottom:1px solid #E5E5E0">${G.wordCount.toLocaleString()}</td></tr><tr><td style="padding:7px 10px;font-weight:600;font-size:12px;border-bottom:1px solid #E5E5E0">${T("pdf_imgs")}</td><td style="padding:7px 10px;font-size:12px;border-bottom:1px solid #E5E5E0">${G.images.total} total</td></tr><tr><td style="padding:7px 10px;font-weight:600;font-size:12px">${T("pdf_https")}</td><td style="padding:7px 10px;font-size:12px">${G.security.isHttps?T("chk_active"):T("chk_no")}</td></tr></table><div style="margin-top:30px;padding-top:16px;border-top:1px solid #E5E5E0;font-size:11px;color:#aaa;text-align:center">WebAnalyzer Pro | by Conexión Digital MM | ${esc(fecha)} | CC BY-NC 4.0</div></div></body></html>`;
  const blob=new Blob([html],{type:"text/html;charset=utf-8"});
  const url=URL.createObjectURL(blob);
  chrome.tabs.create({url:url,active:true},(newTab)=>{
    chrome.tabs.onUpdated.addListener(function listener(tabId,info){
      if(tabId===newTab.id&&info.status==="complete"){
        chrome.tabs.onUpdated.removeListener(listener);
        chrome.scripting.executeScript({target:{tabId:newTab.id},func:()=>{window.print();}});
        URL.revokeObjectURL(url);
      }
    });
  });
  document.getElementById("pdf_ok").style.display="flex";
  setTimeout(()=>{document.getElementById("pdf_ok").style.display="none";},4000);
}

// ═══════════════════════════════════════════════════════
// COPIAR
// ═══════════════════════════════════════════════════════
function copiar(){
  if(!G)return;
  const t=G.technologies;
  const all=[...t.cms,...t.tema,...t.plugins,...t.analytics,...t.server].map(x=>x.name+(x.version?" v"+x.version:""));
  const active=(G.activeRecs||[]).sort((a,b)=>PRI_ORDER[REC_PRIORITY[a]||"low"]-PRI_ORDER[REC_PRIORITY[b]||"low"]);
  const recLines=active.map((k,i)=>`  ${i+1}. [${(REC_PRIORITY[k]||"low").toUpperCase()}] ${T("rec_titles")[k]||k}`);
  const lines=[
    "WebAnalyzer Pro v3.1 — "+(currentLang==="en"?"Report":"Reporte"),
    "URL: "+G.pageUrl,
    (currentLang==="en"?"Platform:":"Plataforma:")+" "+platformLabel(DETECTED_PLATFORM),
    (currentLang==="en"?"Date:":"Fecha:")+" "+new Date().toLocaleDateString(currentLang==="en"?"en-US":"es-PE"),
    "",
    T("s_lbl")+": "+G.score+"/100",
    "Title: "+(G.title||T("not_found"))+" ("+(G.title?G.title.length:0)+" chars)",
    "Description: "+(G.desc||T("not_found")),
    "H1: "+(G.h1s&&G.h1s[0]||T("not_found")),
    "Canonical: "+(G.canonical||T("not_found")),
    "",
    (currentLang==="en"?"Technologies:":"Tecnologias:")+" "+all.join(", "),
    "Schema: "+(G.schemaTypes&&G.schemaTypes.join(", ")||T("not_found")),
    "",
    T("sec_alertas")+":",
    ...G.alerts.map(a=>(a.t==="ok"?"OK ":"WARN ")+a.m),
    ...(recLines.length?["",(currentLang==="en"?"Recommendations:":"Recomendaciones:"),...recLines]:[]),
  ];
  navigator.clipboard.writeText(lines.join("\n")).then(()=>{
    const btn=document.getElementById("btn-copy");
    const orig=btn.innerHTML;
    btn.textContent=T("copied");
    setTimeout(()=>{btn.innerHTML=orig;},2000);
  }).catch(()=>alert(currentLang==="en"?"Could not copy.":"No se pudo copiar."));
}
