# CLAUDE.md

PWA estática (Vite + JavaScript sin framework) para ver en iPhone los eventos EMS de seguridad BHP desde
`Registro_Definitivo_Agente_HSE_BHP.xlsx`. Interfaz y textos en **español**.

## Reglas del proyecto

- **Sin backend y sin envío de datos.** El Excel se procesa solo en el navegador (SheetJS) y se guarda en IndexedDB.
  No agregues analítica, CDNs externos, fuentes remotas ni `fetch` a terceros: todo va empaquetado.
- **Nunca commitear datos** (`*.xlsx`, `*.pdf`, `*.csv`): están en `.gitignore`. Para probar, usa un archivo fuera del repo.
- Mobile-first: probar a 320–430 px de ancho; inputs con `font-size: 16px` (evita el zoom de iOS); respetar `env(safe-area-inset-*)`.
- Colores como tokens CSS en `:root` con su variante oscura (`src/styles.css`). Los gráficos leen los tokens al dibujar.

## Estructura

- `index.html` — marcado, metaetiquetas PWA/iOS.
- `src/excel.js` — lectura del Excel y normalización. La hoja se elige por sus **columnas** (`FIRMA_EVENTOS`: exige
  `Fecha_Evento` o `Titulo_Descripcion`), no por su nombre ni posición: el libro real tiene 11 hojas y `03_Estadisticas`
  comparte `Numero_EMS`/`Tipo_Evento`. Columnas por **nombre** (mapa `ALIAS`), fechas en varios formatos
  (`aFecha`: DD-MM-AAAA, AAAA-MM-DD, «15 de noviembre de 2026», fecha de Excel); las filas sin fecha se muestran igual
  y el aviso cita ejemplos del valor no reconocido, agrupación de `Gerencia_Area` (`REGLAS_GERENCIA`) y de riesgo material (`REGLAS_RIESGO`).
  Definiciones de negocio: `esPendiente` (N° EMS sin asignar) y `esAccidente` (tipo «Lesión»).
- `src/main.js` — estado, filtros, indicadores, lista, detalle (`<dialog>` + `history` para el gesto atrás), registro del SW.
- `src/charts.js` — Chart.js con solo los módulos usados; barras de una serie, etiquetas encima de las barras horizontales.
- `src/store.js` — IndexedDB (un registro: último archivo como ArrayBuffer; se vuelve a leer al abrir).
- `src/sw-template.js` + plugin en `vite.config.js` — genera `dist/sw.js` con la lista de archivos del build (precarga).
  El SW solo se registra en producción.
- `public/` — `manifest.json` e íconos (`scripts/generar_iconos.py`).

## Datos reales (nov 2026)

Libro con 11 hojas (01_Correos, 02_Eventos_EMS, 03_Estadisticas … 10_Reglas_Calidad, 00_Resumen); los eventos están en
`02_Eventos_EMS`, tabla `tblEventos`, 63 filas. `Tipo_Evento`: Hazard / Lesión. `Numero_EMS` numérico o «Pendiente».
`Severidad_Actual` mezcla números y texto (0, 1, X, AL0, Pendiente). `Estado_Revision` hoy es siempre «Pendiente revisión HSE».
No hay columna de severidad potencial (la app la muestra si aparece). `Columna1` es una fórmula con `#REF!`: no se usa.
`Gerencia_Area` es texto libre con muchas variantes: si aparece una nueva gerencia mal agrupada, agrega una regla en `REGLAS_GERENCIA`.

## Comandos

- `npm run dev` · `npm run build` · `npm run preview`
- Publicación: GitHub Pages vía `.github/workflows/deploy.yml` (rama `main`) o Netlify (`netlify.toml`).
- `base: './'` en Vite: rutas relativas, funciona en subcarpetas de GitHub Pages.

## Verificación

Después de cambios: `npm run build`, `npm run preview` y probar con Playwright en un iPhone emulado
(cargar el Excel, revisar indicadores y gráficos, recargar para confirmar IndexedDB, y modo sin conexión).
