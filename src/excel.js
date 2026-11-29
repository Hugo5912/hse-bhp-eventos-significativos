// Lectura del Excel con SheetJS y normalización de cada evento.
// Las columnas se buscan por nombre (no por posición), así la app tolera
// columnas nuevas, reordenadas o faltantes.
import { read, utils } from 'xlsx';

/** Quita tildes, pasa a minúsculas y deja solo letras/números. */
export const clave = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9&]/g, '');

const sinTildes = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// campo interno -> nombres de columna aceptados (ya pasados por clave())
const ALIAS = {
  id: ['idevento', 'id'],
  pagina: ['paginapdf', 'pagina'],
  numeroEms: ['numeroems', 'nems', 'noems', 'ems', 'numeroevento'],
  fecha: ['fechaevento', 'fecha'],
  tipo: ['tipoevento', 'tipo'],
  titulo: ['titulodescripcion', 'titulo', 'descripcion'],
  riesgo: ['riesgomaterialinformado', 'riesgomaterial', 'riesgo'],
  descripcion: ['descripcionevento'],
  control: ['controlcriticoinformado', 'controlcritico'],
  gerencia: ['gerenciaarea', 'gerencia', 'area'],
  severidad: ['severidadactual', 'severidad'],
  potencial: ['severidadpotencial', 'potencial', 'potencialseveridad'],
  lesion: ['lesion'],
  acciones: ['accionesinmediatasinformadas', 'accionesinmediatas'],
  alcanceTecnico: ['alcancetecnico'],
  alcancePractico: ['alcancepractico'],
  aprendizaje: ['aprendizajetransversal', 'aprendizaje'],
  fuente: ['fuente'],
  confianza: ['confianzaextraccion', 'confianza'],
  estado: ['estadorevision', 'estado'],
  observacion: ['observacioncontrolcalidad', 'observacion', 'observaciones'],
};

/** Convierte texto DD-MM-AAAA, fecha de Excel o Date a Date (medianoche local). */
const MESES_ES = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12 };

/** Convierte a Date (medianoche local): texto DD-MM-AAAA, DD-MM-AA, AAAA-MM-DD, «15 de noviembre de 2026»,
 *  «15-nov-2026», fecha de Excel (número de serie, también como texto) o Date. */
export function aFecha(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date && !isNaN(v)) return new Date(v.getFullYear(), v.getMonth(), v.getDate());
  const s = String(v).trim();
  if (/^\d{5}(\.\d+)?$/.test(s) && +s > 20000 && +s < 80000) {
    // número de serie de Excel (días desde 1899-12-30)
    const d = new Date(Math.round((+s - 25569) * 86400000));
    return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  }
  let m = s.match(/(?:^|\D)(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/); // AAAA-MM-DD
  if (m) return valida(+m[1], +m[2], +m[3]);
  m = s.match(/(?:^|\D)(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/); // DD-MM-AAAA o DD-MM-AA
  if (m) return valida(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  const t = sinTildes(s);
  m = t.match(/(\d{1,2})(?:\s*de\s*|[\s\-/.]+)([a-z]{3})[a-z]*\.?(?:\s*de\s*|[\s\-/.,]+)(\d{4})/); // 15 de noviembre de 2026, 15-nov-2026
  if (m && MESES_ES[m[2]]) return valida(+m[3], MESES_ES[m[2]], +m[1]);
  m = t.match(/([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/); // noviembre 15, 2026
  if (m && MESES_ES[m[1]]) return valida(+m[3], MESES_ES[m[1]], +m[2]);
  return null;
}
function valida(a, mes, d) {
  const f = new Date(a, mes - 1, d);
  return f.getMonth() === mes - 1 && f.getDate() === d ? f : null;
}

const texto = (v) => (v == null ? '' : String(v).trim());

function tipoNormal(t) {
  const k = clave(t);
  if (!k) return 'Sin tipo';
  if (k.startsWith('lesion')) return 'Lesión';
  if (k === 'hazard') return 'Hazard';
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function lesionNormal(l) {
  const base = texto(l).split('(')[0].trim();
  const k = clave(base);
  if (!k) return '';
  if (k.startsWith('sinlesion')) return 'Sin lesión';
  if (k === 'na' || k === 'noaplica') return 'N/A';
  return base;
}

function severidadNormal(v) {
  const s = texto(v);
  if (!s) return 'Sin dato';
  if (clave(s) === 'pendiente') return 'Pendiente';
  return s.toUpperCase();
}

// Reglas para agrupar Gerencia_Area (texto libre con muchas variantes).
// El orden importa: la primera regla que coincide gana.
const REGLAS_GERENCIA = [
  [/catodo/, 'Cátodos'],
  [/concentrador|laguna seca/, 'Concentradora'],
  [/ch&c|chancado/, 'Chancado y Correas'],
  [/\bgpm\b/, 'GPM'],
  [/\bgom\b/, 'GOM'],
  [/production mine service|pms&a|drill and blast/, 'PMS&A'],
  [/produccion mina|zona autonoma/, 'Producción Mina'],
  [/gmem|mantencion mina|equipos? (semi )?moviles|semi moviles/, 'Mantención Mina'],
  [/\bi&s\b|i&s ?-/, 'I&S'],
  [/project delivery/, 'Project Delivery'],
  [/\bpmda\b/, 'PMDA'],
  [/operaciones integradas/, 'Operaciones Integradas'],
  [/\bw&l\b|warehouse/, 'Warehouse & Logistics'],
  [/contratos transversales/, 'Contratos Transversales'],
];

export function grupoGerencia(g) {
  const s = sinTildes(g).replace(/\s+/g, ' ').trim();
  if (!s) return 'Sin dato';
  for (const [re, nombre] of REGLAS_GERENCIA) if (re.test(s)) return nombre;
  // por defecto: primer tramo antes de "/" o "|", sin la palabra "Gerencia"
  const primero = String(g).split(/[/|]/)[0].replace(/^\s*gerencia\s+/i, '').trim();
  return primero ? primero.charAt(0).toUpperCase() + primero.slice(1) : 'Sin dato';
}

// Agrupa Riesgo_Material_Informado (mismo riesgo escrito de varias formas).
const REGLAS_RIESGO = [
  [/^(n\/?a|no aplica)\.?$/, 'No aplica'],
  [/caida de persona/, 'Caída de persona desde altura'],
  [/caida de roca/, 'Caída de rocas'],
  [/caida de objeto|caida de carga/, 'Caída de objetos'],
  [/impacto (persona|vehiculo)|equipo movil a persona|persona equipo movil/, 'Impacto vehículo / equipo móvil a persona'],
  [/choque|colision|volcamiento/, 'Choque, colisión y volcamiento'],
  [/atrapamiento|aplastamiento/, 'Atrapamiento / aplastamiento'],
  [/energia electrica|arco electrico/, 'Contacto con energía eléctrica'],
  [/liberacion descontrolada/, 'Liberación descontrolada de energía'],
  [/espacio(s)? confinado/, 'Espacio confinado'],
  [/izaje/, 'Maniobras de izaje'],
  [/incendio/, 'Incendio'],
  [/explosivo/, 'Explosivos'],
  [/ruta/, 'Accidente en ruta'],
  [/inmersion/, 'Inmersión'],
  [/inestabilidad|botadero/, 'Inestabilidad de pila / botadero'],
];

export function grupoRiesgo(r) {
  const s = sinTildes(r).replace(/\s+/g, ' ').trim();
  if (!s) return 'Sin dato';
  for (const [re, nombre] of REGLAS_RIESGO) if (re.test(s)) return nombre;
  const t = String(r).trim().replace(/\.$/, '');
  return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
}

// Agrupa Control_Critico_Informado: el mismo control aparece con prefijos y redacciones distintas
// («Control Crítico N°1 Fallido: …», «C.C 2: …», «Ausente: …»). El orden importa: gana la primera regla.
const REGLAS_CONTROL = [
  [/^(n\/?a|no aplica)\.?$/, 'No aplica'],
  [/electric|puesta a tierra/, 'Instalaciones eléctricas / puesta a tierra'],
  [/explosivo|maxam|camiones fabrica/, 'Explosivos'],
  [/caida de roca|control de terreno|geotecn/, 'Control de terreno / caída de rocas'],
  [/infraestructura vial|lay-?out/, 'Infraestructura vial y control de accesos'],
  [/segregacion|delimitacion/, 'Segregación peatones / vehículos'],
  [/proteccion(es)? fisica/, 'Protecciones físicas (hombre-máquina)'],
  [/proteccion contra caida|caidas, certificacion/, 'Sistemas de protección contra caídas'],
  [/plataforma|escalera|superficies elevada/, 'Plataformas, escaleras y superficies elevadas'],
  [/caida de objeto|objetos que pueden caer|contencion|material acumulado/, 'Caída de objetos / contención'],
  [/atmosferic/, 'Monitoreo y descontaminación atmosférica'],
  [/incendio/, 'Detección y extinción de incendios'],
  [/comunicacion efectiva|frecuencia radial|transmision de alertas/, 'Comunicación efectiva'],
  [/izaje|levante|accesorios/, 'Izaje / levante'],
  [/liberacion descontrolada|aislamiento|bloqueo|energia cero|oleo|neumatic/, 'Control de energías / aislamiento'],
  [/pretil/, 'Pretiles'],
  [/inmovilizacion|parqueo|vehiculos moviles/, 'Inmovilización y seguridad de equipos móviles'],
  [/tecnologias criticas|conduccion segura/, 'Tecnologías para conducción segura'],
  [/acreditacion|verificacion de maquinas|aptas al proposito|mantencion de sistemas|frenos/, 'Equipos aptos y mantenidos'],
  [/acceso|zonas? de exclusion|aoz|interacciones seguras/, 'Control de acceso / zonas de exclusión'],
];

export function grupoControl(c) {
  const s = sinTildes(c).replace(/\s+/g, ' ').trim();
  if (!s) return 'Sin dato';
  for (const [re, nombre] of REGLAS_CONTROL) if (re.test(s)) return nombre;
  // por defecto: el texto sin viñetas ni prefijos tipo «Control crítico N°2 Fallido:»
  const t = String(c).replace(/^[\s•\-]+/, '')
    .replace(/^(control(es)?\s+cr[ií]tico|c\.?\s?c\.?)\s*(n[°º.]*\s*\d+)?\s*(fallido|ausente)?\s*[:\-–]?\s*/i, '')
    .replace(/^(fallido|ausente)\s*[:\-–]?\s*/i, '').trim().replace(/\.$/, '');
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : 'Sin dato';
}

/** ¿El evento está «Pendiente»? = N° EMS todavía sin asignar. */
export const esPendiente = (e) => !e.numeroEms || clave(e.numeroEms) === 'pendiente';
export const esAccidente = (e) => e.tipo === 'Lesión';

// Columnas que identifican la hoja de eventos. Otras hojas (p. ej. 03_Estadisticas) comparten
// algunas (Numero_EMS, Tipo_Evento), pero no Fecha_Evento ni Titulo_Descripcion.
const FIRMA_EVENTOS = ['idevento', 'numeroems', 'fechaevento', 'tipoevento', 'titulodescripcion',
  'riesgomaterialinformado', 'controlcriticoinformado', 'gerenciaarea', 'severidadactual'];

function elegirHoja(wb) {
  let mejor = null;
  for (const n of wb.SheetNames) {
    const fila = (utils.sheet_to_json(wb.Sheets[n], { header: 1, range: 0 })[0] || []).map(clave);
    if (!fila.includes('fechaevento') && !fila.includes('titulodescripcion')) continue;
    const puntaje = FIRMA_EVENTOS.filter((c) => fila.includes(c)).length + (clave(n).includes('evento') ? 0.5 : 0);
    if (puntaje >= 3 && (!mejor || puntaje > mejor.puntaje)) mejor = { n, puntaje };
  }
  if (!mejor) {
    throw new Error(`No encontré la hoja de eventos (con columnas Fecha_Evento y Titulo_Descripcion). Hojas del archivo: ${wb.SheetNames.join(', ')}.`);
  }
  return mejor.n;
}

/**
 * Lee el archivo y devuelve { hoja, eventos, columnas, avisos }.
 * @param {ArrayBuffer} buffer
 */
export function leerExcel(buffer) {
  const wb = read(buffer, { type: 'array', cellDates: true });
  const hoja = elegirHoja(wb);
  const filas = utils.sheet_to_json(wb.Sheets[hoja], { defval: null, raw: true });
  if (!filas.length) throw new Error(`La hoja «${hoja}» no tiene filas.`);

  // mapa campo -> nombre real de la columna
  const encabezados = Object.keys(filas[0]); // con defval:null todas las filas traen todas las columnas
  const col = {};
  for (const [campo, alias] of Object.entries(ALIAS)) {
    for (const a of alias) {
      const real = encabezados.find((h) => clave(h) === a);
      if (real) { col[campo] = real; break; }
    }
  }
  if (!col.fecha && !col.numeroEms && !col.id) {
    throw new Error(`No se reconocen las columnas de eventos en la hoja «${hoja}» (se esperaba ID_Evento, Numero_EMS, Fecha_Evento…).`);
  }

  const avisos = [];
  let sinFecha = 0;
  const ejemplosMalos = [];
  const eventos = [];
  for (const f of filas) {
    const v = (campo) => (col[campo] ? f[col[campo]] : null);
    const titulo = texto(v('titulo'));
    const id = texto(v('id'));
    const numeroEms = texto(v('numeroEms'));
    if (!titulo && !id && !numeroEms) continue; // fila vacía
    const fecha = aFecha(v('fecha'));
    if (!fecha) {
      sinFecha++;
      const crudo = v('fecha');
      if (ejemplosMalos.length < 3 && crudo != null && crudo !== '') ejemplosMalos.push(`«${String(crudo).slice(0, 40)}»`);
    }
    const gerencia = texto(v('gerencia'));
    const riesgo = texto(v('riesgo'));
    eventos.push({
      id: id || (numeroEms && clave(numeroEms) !== 'pendiente' ? `EMS-${numeroEms}` : `fila-${eventos.length + 2}`),
      pagina: texto(v('pagina')),
      numeroEms,
      fecha,
      fechaTexto: texto(v('fecha') instanceof Date ? '' : v('fecha')),
      tipo: tipoNormal(texto(v('tipo'))),
      titulo,
      riesgo,
      riesgoGrupo: grupoRiesgo(riesgo),
      descripcion: texto(v('descripcion')),
      control: texto(v('control')),
      controlGrupo: grupoControl(texto(v('control'))),
      gerencia,
      gerenciaGrupo: grupoGerencia(gerencia),
      severidad: severidadNormal(v('severidad')),
      potencial: col.potencial ? severidadNormal(v('potencial')) : null,
      lesion: lesionNormal(v('lesion')),
      lesionDetalle: texto(v('lesion')),
      acciones: texto(v('acciones')),
      alcanceTecnico: texto(v('alcanceTecnico')),
      alcancePractico: texto(v('alcancePractico')),
      aprendizaje: texto(v('aprendizaje')),
      fuente: texto(v('fuente')),
      confianza: texto(v('confianza')),
      estado: texto(v('estado')) || 'Sin estado',
      observacion: texto(v('observacion')),
    });
  }
  if (!eventos.length) throw new Error(`La hoja «${hoja}» no tiene eventos.`);
  if (!col.fecha) {
    avisos.push(`No encontré la columna Fecha_Evento en la hoja «${hoja}». Columnas: ${encabezados.slice(0, 25).join(', ')}.`);
  } else if (sinFecha) {
    avisos.push(`${sinFecha} de ${eventos.length} evento(s) sin fecha reconocible: aparecen en la lista, pero no en el gráfico por fecha.` +
      (ejemplosMalos.length ? ` Ejemplos de lo que dice la columna ${col.fecha}: ${ejemplosMalos.join(', ')}.` : ` La columna ${col.fecha} está vacía.`));
  }

  eventos.sort((a, b) => (b.fecha?.getTime() ?? 0) - (a.fecha?.getTime() ?? 0) || b.id.localeCompare(a.id));
  return { hoja, eventos, columnas: col, avisos };
}
