# WebAnalyzer Pro 🔍

**Extensión de Chrome para auditoría SEO completa** — Analiza páginas individuales o sitios completos. Detecta tecnologías, valida meta tags, schema, estructura y da recomendaciones de solución paso a paso.

[![License: CC BY-NC 4.0](https://img.shields.io/badge/License-CC%20BY--NC%204.0-lightgrey.svg)](https://creativecommons.org/licenses/by-nc/4.0/)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-blue.svg)](https://developer.chrome.com/docs/extensions/mv3/)
[![Version](https://img.shields.io/badge/version-3.0-green.svg)](https://github.com/tu-usuario/webanalyzer-conexion)

---

## ✨ Funcionalidades v3.0

| Módulo | Descripción |
|--------|-------------|
| 📊 **Resumen** | Score SEO visual, alertas priorizadas, botones PDF y copiar |
| 🌐 **Auditor de sitio** | Analiza TODAS las páginas del sitio — meta tags, H1, schema |
| ⚙️ **Tecnologías** | CMS, tema, plugins, frameworks, analytics, CDN, servidor |
| 🔎 **SEO** | Title, meta description, H1, canonical, Open Graph, Twitter Card |
| 🧩 **Schema** | Datos estructurados JSON-LD con vista de código |
| 📄 **Contenido** | Palabras, headings, imágenes, seguridad, HTTPS, GDPR |
| 🔗 **Links** | Links internos y externos con conteo |
| 🔥 **Soluciones** | Recomendaciones paso a paso + prioridad de errores |

### Nuevas funciones v3.0
- 🌐 **Toggle ES/EN** — idioma automático según el navegador, cambio con un clic
- 🔥 **Pestaña Soluciones** — qué hacer + prioridad (CRÍTICO / ALTO / MEDIO / BAJO)
- 📄 **PDF bilingüe** — reporte exportable incluye sección de recomendaciones
- 📋 **Copiar resumen** — incluye las recomendaciones ordenadas por prioridad
- 📌 **Punto rojo** en la pestaña Soluciones cuando hay problemas detectados
- 🌙 **Modo oscuro** + licencia CC BY-NC 4.0

---

## 🚀 Instalación (modo desarrollador)

1. Clona el repositorio:
   ```bash
   git clone https://github.com/tu-usuario/webanalyzer-conexion.git
   ```

2. Abre Chrome → `chrome://extensions/`

3. Activa **Modo desarrollador** (esquina superior derecha)

4. Clic en **Cargar descomprimida** → selecciona la carpeta `webanalyzer-conexion`

5. ¡El ícono aparece en la barra de herramientas!

---

## 📁 Estructura del proyecto

```
webanalyzer-conexion/
├── manifest.json     # Config MV3 — v3.0
├── popup.html        # UI del popup con todas las pestañas
├── popup.js          # Lógica: i18n, análisis, render, PDF, soluciones
├── content.js        # Script inyectado en la página analizada
├── results.html      # UI del auditor de sitio completo
├── results.js        # Lógica del auditor multi-página
├── icon16.png
├── icon48.png
├── icon128.png
├── LICENSE           # CC BY-NC 4.0
└── README.md
```

---

## 🌐 Idiomas

| Idioma | Detección | Cambio manual |
|--------|-----------|---------------|
| 🇪🇸 Español | `navigator.language` empieza con `es` | Botón **EN** en el header |
| 🇺🇸 English | Cualquier otro idioma | Botón **ES** en el header |

La preferencia se guarda en `localStorage`.

---

## 🔥 Pestaña Soluciones

Cada problema detectado incluye:
- **Título del problema** con badge de prioridad (CRÍTICO / ALTO / MEDIO / BAJO)
- **Pasos numerados** para resolverlo (específicos para WordPress, manual, etc.)
- **Agrupación por prioridad** — saber qué corregir primero

Problemas cubiertos: title, meta description, H1, canonical, HTTPS, og:image, Schema, alt en imágenes.

---

## 📤 Para subir a GitHub

```bash
git init
git add .
git commit -m "WebAnalyzer Pro v3.0 - i18n + Soluciones + Auditor de sitio"
git branch -M main
git remote add origin https://github.com/tu-usuario/webanalyzer-conexion.git
git push -u origin main
```

---

## 🤝 Contribuciones

Bienvenidas para uso **no comercial**:

1. Fork del repo
2. `git checkout -b feature/mi-mejora`
3. `git commit -m 'Agrega mejora'`
4. `git push origin feature/mi-mejora`
5. Abre un Pull Request

---

## 📄 Licencia

**Creative Commons Attribution-NonCommercial 4.0 (CC BY-NC 4.0)**

Puedes usar, compartir y adaptar libremente **sin fines comerciales** dando crédito a Conexión Digital MM.
Para uso comercial, contacta directamente.

---

**WebAnalyzer Pro v3.0** | by Conexión Digital MM 🚀
