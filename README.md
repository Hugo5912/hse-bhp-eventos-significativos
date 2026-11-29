# Eventos HSE BHP — app para iPhone (PWA)

Aplicación web instalable en iPhone para ver los eventos significativos de seguridad (EMS) del archivo
`Registro_Definitivo_Agente_HSE_BHP.xlsx`.

- **Privada por diseño:** el Excel se lee en el teléfono con SheetJS. No se sube a ningún servidor; la app no tiene backend.
- **Recuerda el último archivo** (IndexedDB): al abrirla ya muestra los datos.
- **Funciona sin conexión** (service worker) una vez instalada.
- Diseño para celular, en español, con modo claro y oscuro.

## Qué muestra

| Sección | Contenido |
|---|---|
| Indicadores | Total de eventos · Eventos del mes actual · **Pendiente** (N° EMS sin asignar) · **Accidentes** (eventos tipo «Lesión»). Al tocar un indicador se abre la lista filtrada. |
| Gráficos | Eventos por día (o por mes, cuando hay más de un mes) · por tipo · por gerencia/área (agrupada) · por riesgo material (agrupado) · por control crítico (agrupado). Si el Excel trae una columna de severidad potencial, aparece su gráfico. Al tocar una barra de gerencia, riesgo o control crítico se filtra la lista. |
| Lista | Filtros por fechas, tipo, gerencia, riesgo, estado de revisión y «solo pendientes» · buscador por N° EMS o ID · al tocar un evento se abre su ficha completa. |

### Formato de Excel esperado

El libro puede tener otras hojas (Correos, Estadísticas, etc.): la app elige la hoja de eventos por sus columnas
(hoy `02_Eventos_EMS`) y muestra al final del Resumen qué hoja leyó y la fecha del archivo. Reconoce las columnas **por su nombre**:
`ID_Evento`, `Numero_EMS`, `Fecha_Evento` (texto `DD-MM-AAAA` o fecha de Excel), `Tipo_Evento`, `Titulo_Descripcion`, `Descripcion_Evento`,
`Riesgo_Material_Informado`, `Control_Critico_Informado`, `Gerencia_Area`, `Severidad_Actual`, `Lesion`,
`Acciones_Inmediatas_Informadas`, `Alcance_Tecnico`, `Alcance_Practico`, `Aprendizaje_Transversal`, `Fuente`,
`Confianza_Extraccion`, `Estado_Revision`, `Observacion_Control_Calidad`. Las columnas extra se ignoran; si falta alguna, su gráfico o dato no aparece.

## Uso diario en el iPhone

1. (Una vez) Instala **OneDrive**, inicia sesión con la cuenta corporativa y marca el archivo como *disponible sin conexión*. En la app **Archivos** → Explorar → «…» → Editar, activa OneDrive.
2. Abre la app **HSE BHP** → **Cargar Excel** → Archivos → OneDrive → carpeta *AGENTE HSE BHP - PRUEBA* → `Registro_Definitivo_Agente_HSE_BHP.xlsx`.
3. Listo: los datos quedan guardados en el teléfono hasta que cargues otro archivo.

Si la app avisa que el último evento es de hace varios días, probablemente cargaste una copia antigua de OneDrive:
abre la app **OneDrive**, espera que el archivo se sincronice y vuelve a cargarlo.

## Desarrollo

Requiere Node.js 20 o superior.

```bash
npm install
npm run dev        # servidor local (también accesible desde el teléfono en la misma red)
npm run build      # genera dist/ (incluye dist/sw.js)
npm run preview    # sirve dist/ para probar el modo sin conexión
```

`npm run icons` regenera los íconos (requiere Python 3 y Pillow).

## Publicar gratis

El sitio publicado **no contiene datos**: solo el código. Aun así, nunca subas el Excel al repositorio (`.gitignore` ya lo excluye).

### Opción A: GitHub Pages (automático)

1. Crea un repositorio en GitHub (en el plan gratuito, Pages requiere que sea **público**; el código no contiene datos).
2. Sube el proyecto a la rama `main`:
   ```bash
   git remote add origin https://github.com/USUARIO/hse-bhp-pwa.git
   git push -u origin main
   ```
3. En GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. El flujo `.github/workflows/deploy.yml` compila y publica en cada `push`. La dirección queda en
   `https://USUARIO.github.io/hse-bhp-pwa/` (también se ve en la pestaña *Actions*).

### Opción B: Netlify

- **Con el repositorio:** en app.netlify.com → *Add new site → Import an existing project* → elige el repositorio. `netlify.toml` ya define el comando (`npm run build`) y la carpeta (`dist`).
- **Sin GitHub:** ejecuta `npm run build` y arrastra la carpeta `dist/` a app.netlify.com/drop.

## Instalar en el iPhone

1. Abre la dirección publicada en **Safari** (debe ser Safari).
2. Toca **Compartir** (cuadrado con flecha) → **Agregar a pantalla de inicio** → **Agregar**.
3. Abre la app desde el ícono **HSE BHP**. Se ve a pantalla completa, sin la barra de Safari.
4. Toca **Cargar Excel** y elige el archivo.

Notas:
- La app instalada guarda sus datos aparte de Safari: carga el Excel desde la app instalada, no desde Safari.
- Para recibir una versión nueva publicada, abre la app con conexión; la actualización se aplica al volver a abrirla.
- Si iOS borra los datos del sitio (poco espacio o configuración de privacidad), basta con volver a cargar el Excel.

## Seguridad

Se usa `xlsx` 0.18.5 desde npm, la última versión publicada allí. npm audit reporta dos avisos (prototype pollution y ReDoS)
que solo afectan al abrir archivos maliciosos; aquí solo se abren archivos propios. Para usar la versión corregida
(0.20.3+), instálala desde el CDN oficial de SheetJS:

```bash
npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz
```
