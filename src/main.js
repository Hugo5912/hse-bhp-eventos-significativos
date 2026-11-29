import './styles.css';
import { leerExcel, esPendiente, esAccidente, aFecha } from './excel.js';
import { guardarArchivo, leerArchivo, pedirPersistencia } from './store.js';
import { barras, contar } from './charts.js';

const $ = (sel) => document.querySelector(sel);
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_LARGO = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const FILTROS_VACIOS = { desde: '', hasta: '', tipo: '', gerencia: '', riesgo: '', control: '', estado: '', pendiente: false, q: '' };
const estado = { eventos: [], meta: null, tab: 'resumen', f: { ...FILTROS_VACIOS } };

// ---------- utilidades ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dd = (n) => String(n).padStart(2, '0');
const fechaCorta = (d) => (d ? `${dd(d.getDate())}-${dd(d.getMonth() + 1)}-${d.getFullYear()}` : 'Sin fecha');
const isoDia = (d) => `${d.getFullYear()}-${dd(d.getMonth() + 1)}-${dd(d.getDate())}`;
const plural = (n, s, p = s + 's') => `${n} ${n === 1 ? s : p}`;

function aviso(msg, tipo = 'info') {
  const el = $('#aviso');
  if (!msg) { el.hidden = true; return; }
  el.textContent = msg;
  el.dataset.tipo = tipo;
  el.hidden = false;
}

// ---------- carga de datos ----------
async function procesar(reg, guardar) {
  const { eventos, hoja, avisos } = leerExcel(reg.buffer);
  estado.eventos = eventos;
  estado.meta = { nombre: reg.nombre, guardado: reg.guardado, modificado: reg.modificado, hoja };
  if (guardar) await guardarArchivo(reg);
  llenarSelects();
  render();

  // Aviso si los datos parecen antiguos (p. ej. copia de OneDrive sin sincronizar)
  const ultimo = eventos.map((e) => e.fecha).filter(Boolean).sort((a, b) => b - a)[0];
  const dias = ultimo ? Math.floor((Date.now() - ultimo) / 86400000) : 0;
  if (dias > 3) {
    avisos.unshift(`El último evento es del ${fechaCorta(ultimo)} (hace ${dias} días). Si esperabas datos más recientes, el archivo puede ser una copia antigua: abre la app OneDrive para que se sincronice y vuelve a cargarlo.`);
  }
  aviso(avisos.join(' '), dias > 3 ? 'error' : 'info');
}

$('#input-excel').addEventListener('change', async (ev) => {
  const file = ev.target.files?.[0];
  ev.target.value = '';
  if (!file) return;
  try {
    aviso('Leyendo archivo…');
    const buffer = await file.arrayBuffer();
    estado.f = { ...FILTROS_VACIOS };
    await procesar({ nombre: file.name, guardado: Date.now(), modificado: file.lastModified || null, buffer }, true);
    pedirPersistencia();
  } catch (err) {
    console.error(err);
    aviso(`No se pudo leer el archivo: ${err.message}`, 'error');
  }
});

async function iniciar() {
  try {
    const reg = await leerArchivo();
    if (reg?.buffer) await procesar(reg, false);
    else render();
  } catch (err) {
    console.error(err);
    aviso(`No se pudo abrir el último archivo guardado: ${err.message}. Vuelve a cargar el Excel.`, 'error');
    render();
  }
}

// ---------- filtros ----------
function opciones(sel, valores, todos) {
  const actual = sel.value;
  sel.innerHTML = `<option value="">${todos}</option>` +
    valores.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
  sel.value = valores.includes(actual) ? actual : '';
}

function llenarSelects() {
  const uniq = (campo) => [...new Set(estado.eventos.map((e) => e[campo]))].sort((a, b) => a.localeCompare(b, 'es'));
  opciones($('#f-tipo'), uniq('tipo'), 'Todos');
  opciones($('#f-gerencia'), uniq('gerenciaGrupo'), 'Todas');
  opciones($('#f-riesgo'), uniq('riesgoGrupo'), 'Todos');
  opciones($('#f-control'), uniq('controlGrupo'), 'Todos');
  opciones($('#f-estado'), uniq('estado'), 'Todos');
}

function sincronizarControles() {
  const f = estado.f;
  $('#f-desde').value = f.desde; $('#f-hasta').value = f.hasta;
  $('#f-tipo').value = f.tipo; $('#f-gerencia').value = f.gerencia;
  $('#f-riesgo').value = f.riesgo; $('#f-control').value = f.control; $('#f-estado').value = f.estado;
  $('#f-pendiente').checked = f.pendiente; $('#buscar').value = f.q;
}

const CONTROLES = { 'f-desde': 'desde', 'f-hasta': 'hasta', 'f-tipo': 'tipo', 'f-gerencia': 'gerencia', 'f-riesgo': 'riesgo', 'f-control': 'control', 'f-estado': 'estado' };
for (const [id, campo] of Object.entries(CONTROLES)) {
  $('#' + id).addEventListener('change', (e) => { estado.f[campo] = e.target.value; render(); });
}
$('#f-pendiente').addEventListener('change', (e) => { estado.f.pendiente = e.target.checked; render(); });
$('#f-limpiar').addEventListener('click', () => { estado.f = { ...FILTROS_VACIOS }; render(); });
$('#buscar').addEventListener('input', (e) => { estado.f.q = e.target.value; renderLista(); });

/** Aplica los filtros (sin el buscador, que solo afecta la lista). */
function filtrados() {
  const f = estado.f;
  const desde = f.desde ? aFecha(f.desde) : null;
  const hasta = f.hasta ? aFecha(f.hasta) : null;
  return estado.eventos.filter((e) =>
    (!desde || (e.fecha && e.fecha >= desde)) &&
    (!hasta || (e.fecha && e.fecha <= hasta)) &&
    (!f.tipo || e.tipo === f.tipo) &&
    (!f.gerencia || e.gerenciaGrupo === f.gerencia) &&
    (!f.riesgo || e.riesgoGrupo === f.riesgo) &&
    (!f.control || e.controlGrupo === f.control) &&
    (!f.estado || e.estado === f.estado) &&
    (!f.pendiente || esPendiente(e)));
}

function contarFiltrosActivos() {
  const f = estado.f;
  return ['desde', 'hasta', 'tipo', 'gerencia', 'riesgo', 'control', 'estado'].filter((k) => f[k]).length + (f.pendiente ? 1 : 0);
}

// ---------- pestañas ----------
document.querySelectorAll('[role=tab]').forEach((b) => b.addEventListener('click', () => irA(b.dataset.tab)));
function irA(tab) {
  estado.tab = tab;
  document.querySelectorAll('[role=tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  $('#panel-resumen').hidden = tab !== 'resumen';
  $('#panel-eventos').hidden = tab !== 'eventos';
  render();
  window.scrollTo({ top: 0 });
}

// KPI: tocar un indicador abre la lista filtrada
document.querySelectorAll('.kpi').forEach((b) => b.addEventListener('click', () => {
  const f = { ...FILTROS_VACIOS };
  const k = b.dataset.kpi;
  if (k === 'mes') {
    const hoy = new Date();
    f.desde = isoDia(new Date(hoy.getFullYear(), hoy.getMonth(), 1));
    f.hasta = isoDia(new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0));
  }
  if (k === 'pendiente') f.pendiente = true;
  if (k === 'accidentes') f.tipo = 'Lesión';
  estado.f = f;
  irA('eventos');
}));

// ---------- render ----------
function render() {
  const hay = estado.eventos.length > 0;
  $('#vacio').hidden = hay;
  $('#app').hidden = !hay;
  if (!hay) { $('#archivo-info').textContent = 'Sin datos cargados'; return; }

  const m = estado.meta;
  const hora = (t) => { const d = new Date(t); return `${fechaCorta(d)} ${dd(d.getHours())}:${dd(d.getMinutes())}`; };
  const ref = m.modificado || m.guardado;
  $('#archivo-info').textContent = `${plural(estado.eventos.length, 'evento')} · ${m.modificado ? 'archivo' : 'cargado'} ${hora(ref).slice(0, 5)} ${hora(ref).slice(-5)}`;
  $('#fuente-info').textContent = `Hoja «${m.hoja}» de ${m.nombre}` +
    (m.modificado ? ` · archivo modificado el ${hora(m.modificado)}` : '') + ` · cargado el ${hora(m.guardado)}.`;

  sincronizarControles();
  const n = contarFiltrosActivos();
  $('#filtros-activos').hidden = !n;
  $('#filtros-activos').textContent = n;

  const lista = filtrados();
  $('#tab-count').textContent = lista.length;
  if (estado.tab === 'resumen') renderResumen(lista);
  else renderLista();
}

function renderResumen(ev) {
  const hoy = new Date();
  const delMes = ev.filter((e) => e.fecha && e.fecha.getMonth() === hoy.getMonth() && e.fecha.getFullYear() === hoy.getFullYear());
  $('#k-total').textContent = ev.length;
  const fechas = ev.map((e) => e.fecha).filter(Boolean).sort((a, b) => a - b);
  $('#k-total-sub').textContent = fechas.length ? `${fechaCorta(fechas[0])} a ${fechaCorta(fechas.at(-1))}` : '';
  $('#k-mes').textContent = delMes.length;
  $('#k-mes-sub').textContent = `${MESES_LARGO[hoy.getMonth()]} ${hoy.getFullYear()}`;
  $('#k-pend').textContent = ev.filter(esPendiente).length;
  $('#k-acc').textContent = ev.filter(esAccidente).length;

  const porRevisar = ev.filter((e) => /pendiente/i.test(e.estado)).length;
  $('#k-revision').textContent = porRevisar ? `${porRevisar} de ${ev.length} eventos en «Pendiente revisión HSE».` : '';

  renderTiempo(ev);
  barras('c-tipo', contar(ev, 'tipo'));
  barras('c-gerencia', {
    ...contar(ev, 'gerenciaGrupo', { top: 10 }),
    onClick: (label) => { if (label !== 'Otras') { estado.f.gerencia = label; irA('eventos'); } },
  });
  barras('c-riesgo', {
    ...contar(ev, 'riesgoGrupo', { top: 12 }),
    onClick: (label) => { if (label !== 'Otras') { estado.f.riesgo = label; irA('eventos'); } },
  });

  const ordenSev = (a, b) => {
    const na = /^\d+$/.test(a), nb = /^\d+$/.test(b);
    return na && nb ? a - b : na ? -1 : nb ? 1 : a.localeCompare(b, 'es');
  };
  barras('c-control', {
    ...contar(ev, 'controlGrupo', { top: 14 }),
    onClick: (label) => { if (label !== 'Otras') { estado.f.control = label; irA('eventos'); } },
  });
  const tienePot = ev.some((e) => e.potencial != null);
  $('#card-potencial').hidden = !tienePot;
  if (tienePot) barras('c-potencial', { ...contar(ev, 'potencial', { orden: ordenSev }), horizontal: false });
}

function renderTiempo(ev) {
  const fechas = ev.map((e) => e.fecha).filter(Boolean);
  if (!fechas.length) { barras('c-tiempo', { labels: [], values: [] }); return; }
  const min = new Date(Math.min(...fechas)), max = new Date(Math.max(...fechas));
  const meses = (max.getFullYear() - min.getFullYear()) * 12 + max.getMonth() - min.getMonth() + 1;
  const labels = [], claves = [], titulos = [];
  if (meses > 1) {
    $('#t-tiempo').textContent = 'Eventos por mes';
    for (let d = new Date(min.getFullYear(), min.getMonth(), 1); d <= max; d.setMonth(d.getMonth() + 1)) {
      claves.push(`${d.getFullYear()}-${d.getMonth()}`);
      labels.push(`${MESES[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`);
      titulos.push(`${MESES_LARGO[d.getMonth()]} ${d.getFullYear()}`);
    }
  } else {
    $('#t-tiempo').textContent = `Eventos por día · ${MESES_LARGO[min.getMonth()]} ${min.getFullYear()}`;
    for (let d = new Date(min); d <= max; d.setDate(d.getDate() + 1)) {
      claves.push(isoDia(d));
      labels.push(String(d.getDate()));
      titulos.push(fechaCorta(d));
    }
  }
  const cuenta = new Map(claves.map((k) => [k, 0]));
  for (const f of fechas) {
    const k = meses > 1 ? `${f.getFullYear()}-${f.getMonth()}` : isoDia(f);
    cuenta.set(k, (cuenta.get(k) || 0) + 1);
  }
  barras('c-tiempo', { labels, values: claves.map((k) => cuenta.get(k)), horizontal: false, tooltipTitles: titulos });
}

function chipTipo(e) {
  return `<span class="chip ${esAccidente(e) ? 'chip--alerta' : ''}">${esc(e.tipo)}</span>`;
}

function renderLista() {
  const q = estado.f.q.trim().toLowerCase().replace(/\s+/g, '');
  let ev = filtrados();
  if (q) ev = ev.filter((e) => e.numeroEms.toLowerCase().includes(q) || e.id.toLowerCase().includes(q));
  $('#lista-info').textContent = `${plural(ev.length, 'evento')}${contarFiltrosActivos() || q ? ' (filtrados)' : ''}`;
  const ul = $('#lista');
  if (!ev.length) { ul.innerHTML = '<li class="lista__vacia">No hay eventos con estos filtros.</li>'; return; }
  ul.innerHTML = ev.map((e) => `
    <li><button class="item" data-id="${esc(e.id)}">
      <span class="item__top">
        <span>${esc(fechaCorta(e.fecha))}</span>
        <span class="item__ems">${esPendiente(e) ? '<span class="chip chip--pend">EMS pendiente</span>' : 'EMS ' + esc(e.numeroEms)}</span>
      </span>
      <span class="item__titulo">${esc(e.titulo || '(sin título)')}</span>
      <span class="item__pie">${chipTipo(e)}<span class="muted">${esc(e.gerenciaGrupo)}</span></span>
    </button></li>`).join('');
}

$('#lista').addEventListener('click', (ev) => {
  const btn = ev.target.closest('.item');
  if (btn) abrirDetalle(btn.dataset.id);
});

// ---------- detalle ----------
const CAMPOS_DETALLE = [
  ['Descripción del evento', 'descripcion'],
  ['Riesgo material informado', 'riesgo'],
  ['Control crítico informado', 'control'],
  ['Gerencia / área', 'gerencia'],
  ['Lesión', 'lesionDetalle'],
  ['Acciones inmediatas informadas', 'acciones'],
  ['Alcance técnico', 'alcanceTecnico'],
  ['Alcance práctico', 'alcancePractico'],
  ['Aprendizaje transversal', 'aprendizaje'],
  ['Observación de control de calidad', 'observacion'],
  ['Fuente', 'fuente'],
];

function abrirDetalle(id) {
  const e = estado.eventos.find((x) => x.id === id);
  if (!e) return;
  const datos = [
    ['Fecha del evento', fechaCorta(e.fecha)],
    ['N° EMS', esPendiente(e) ? 'Pendiente' : e.numeroEms],
    ['Tipo', e.tipo],
    ['Severidad actual', e.severidad],
    ...(e.potencial != null ? [['Severidad potencial', e.potencial]] : []),
    ['Estado de revisión', e.estado],
    ['Confianza de extracción', e.confianza || '—'],
    ['ID del evento', e.id],
    ...(e.pagina ? [['Página del PDF', e.pagina]] : []),
  ];
  $('#detalle-body').innerHTML = `
    <p class="muted">${esc(fechaCorta(e.fecha))} · ${esPendiente(e) ? 'EMS pendiente' : 'EMS ' + esc(e.numeroEms)}</p>
    <h2>${esc(e.titulo || '(sin título)')}</h2>
    <p class="chips">${chipTipo(e)}<span class="chip">Severidad ${esc(e.severidad)}</span><span class="chip">${esc(e.estado)}</span></p>
    <dl class="datos">${datos.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${CAMPOS_DETALLE.filter(([, c]) => e[c]).map(([k, c]) => `<section class="bloque"><h3>${esc(k)}</h3><p>${esc(e[c])}</p></section>`).join('')}
  `;
  const dlg = $('#detalle');
  dlg.showModal();
  dlg.scrollTop = 0;
  history.pushState({ detalle: true }, '');
}

function cerrarDetalle() { if ($('#detalle').open) $('#detalle').close(); }
$('#detalle-cerrar').addEventListener('click', () => history.back());
$('#detalle').addEventListener('cancel', (e) => { e.preventDefault(); history.back(); });
window.addEventListener('popstate', cerrarDetalle);

// Redibujar gráficos al cambiar entre modo claro y oscuro
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => render());

// ---------- service worker (solo en el build publicado) ----------
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(console.error));
}

iniciar();
