// Gráficos con Chart.js (solo los módulos necesarios, empaquetados localmente).
import { Chart, BarController, BarElement, CategoryScale, LinearScale, Tooltip } from 'chart.js';

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip);

const instancias = new Map();
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

// Etiqueta de valor al final de cada barra (en el celular no hay "hover").
const etiquetasValor = {
  id: 'etiquetasValor',
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    const meta = chart.getDatasetMeta(0);
    const horizontal = chart.options.indexAxis === 'y';
    ctx.save();
    ctx.fillStyle = css('--texto-2');
    ctx.font = `600 12px ${css('--fuente')}`;
    meta.data.forEach((bar, i) => {
      const v = chart.data.datasets[0].data[i];
      if (!v) return;
      if (horizontal) {
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(v, bar.x + 6, bar.y);
      } else {
        ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.fillText(v, bar.x, bar.y - 4);
      }
    });
    ctx.restore();
  },
};

// En barras horizontales el nombre de la categoría va ENCIMA de cada barra
// (en pantallas angostas un eje lateral recorta los nombres largos).
const etiquetasCategoria = {
  id: 'etiquetasCategoria',
  afterDatasetsDraw(chart) {
    if (chart.options.indexAxis !== 'y') return;
    const { ctx, chartArea } = chart;
    const ancho = chartArea.right - chartArea.left + 24;
    ctx.save();
    ctx.fillStyle = css('--texto');
    ctx.font = `13px ${css('--fuente')}`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    chart.getDatasetMeta(0).data.forEach((bar, i) => {
      let t = String(chart.data.labels[i]);
      if (ctx.measureText(t).width > ancho) {
        while (t.length > 1 && ctx.measureText(t + '…').width > ancho) t = t.slice(0, -1);
        t += '…';
      }
      ctx.fillText(t, chartArea.left, bar.y - bar.height / 2 - 3);
    });
    ctx.restore();
  },
};

const recortar = (s, n = 24) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/**
 * Dibuja (o redibuja) un gráfico de barras de una sola serie.
 * @param {string} id  id del <canvas>
 * @param {{labels:string[], values:number[], horizontal?:boolean, onClick?:(label:string)=>void, tooltipTitles?:string[]}} d
 */
export function barras(id, d) {
  instancias.get(id)?.destroy();
  const canvas = document.getElementById(id);
  const wrap = canvas.parentElement;
  const horizontal = d.horizontal ?? true;
  wrap.style.height = horizontal ? `${Math.max(d.labels.length, 1) * 44 + 8}px` : '220px';

  const grid = css('--grilla');
  const texto2 = css('--texto-2');
  const fuente = css('--fuente');
  const max = Math.max(0, ...d.values);

  const chart = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: d.labels,
      datasets: [{
        data: d.values,
        backgroundColor: css('--serie-1'),
        hoverBackgroundColor: css('--serie-1-hover'),
        borderRadius: 4,
        borderSkipped: 'start',
        maxBarThickness: horizontal ? 16 : 28,
        categoryPercentage: horizontal ? 0.4 : 0.8,
        barPercentage: 0.9,
      }],
    },
    options: {
      indexAxis: horizontal ? 'y' : 'x',
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      layout: { padding: horizontal ? { right: 28, top: 8 } : { top: 18 } },
      scales: {
        [horizontal ? 'x' : 'y']: {
          beginAtZero: true,
          suggestedMax: max + (horizontal ? 0 : 1),
          ticks: { precision: 0, color: texto2, font: { family: fuente, size: 11 } },
          grid: { color: grid },
          border: { display: false },
          display: !horizontal,
        },
        [horizontal ? 'y' : 'x']: {
          ticks: {
            color: texto2,
            font: { family: fuente, size: 12 },
            autoSkip: !horizontal,
            maxRotation: 0,
            callback(v) { return recortar(this.getLabelForValue(v), 10); },
          },
          grid: { display: false },
          border: { color: grid },
          display: !horizontal,
        },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          displayColors: false,
          callbacks: {
            title: (items) => d.tooltipTitles?.[items[0].dataIndex] ?? items[0].label,
            label: (item) => `${item.raw} evento${item.raw === 1 ? '' : 's'}`,
          },
        },
      },
      onClick: d.onClick
        ? (_e, els) => { if (els.length) d.onClick(d.labels[els[0].index], els[0].index); }
        : undefined,
      onHover: d.onClick
        ? (e, els) => { e.native.target.style.cursor = els.length ? 'pointer' : 'default'; }
        : undefined,
    },
    plugins: [etiquetasValor, etiquetasCategoria],
  });
  instancias.set(id, chart);
}

/** Cuenta por categoría y devuelve las N mayores + "Otras". */
export function contar(eventos, campo, { top = 8, orden } = {}) {
  const m = new Map();
  for (const e of eventos) m.set(e[campo], (m.get(e[campo]) || 0) + 1);
  let pares = [...m.entries()];
  if (orden) pares.sort((a, b) => orden(a[0], b[0]));
  else pares.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'));
  if (!orden && pares.length > top) {
    const resto = pares.slice(top - 1).reduce((s, p) => s + p[1], 0);
    pares = [...pares.slice(0, top - 1), ['Otras', resto]];
  }
  return { labels: pares.map((p) => p[0]), values: pares.map((p) => p[1]) };
}
