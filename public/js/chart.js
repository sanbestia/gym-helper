// The Evolución chart, drawn with uPlot (loaded only when a chart opens). The rules of
// docs/design/screens.md: a real time scale, month ticks (years for Todo), y not from zero,
// and a dashed line over a gap of more than 3 weeks. Grays and white only (DESIGN.md).
import { breaks, dayMs, yAxis } from './evolution.js';
import { num } from './format.js';

const HEIGHT_PX = 220;
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DAY_MS = 86_400_000;

const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// Month starts between x0 and x1 (ms): every month for 3 months, every 3 for a year, else Januaries.
function monthTicks(x0, x1, spanDays) {
  const every = spanDays <= 92 ? 1 : spanDays <= 366 ? 3 : 12;
  const d = new Date(x0);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + 1);
  const ticks = [];
  for (; d.getTime() <= x1; d.setUTCMonth(d.getUTCMonth() + 1)) {
    if (d.getUTCMonth() % every) continue;
    const label = every === 12 ? String(d.getUTCFullYear())
      : d.getUTCMonth() === 0 || every === 3 ? `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}` : MONTHS[d.getUTCMonth()];
    ticks.push({ at: d.getTime(), label });
  }
  return ticks;
}

// Draw `points` ({ date, value }) in `box`. `onPick(index)` runs on a tap, with the nearest point.
// Returns a function that removes the chart.
export async function drawChart(box, points, { unit, today, spanDays, selected, onPick }) {
  const { default: uPlot } = await import('./vendor/uplot.js');
  const x1 = dayMs(today);
  const x0 = Number.isFinite(spanDays) ? x1 - spanDays * DAY_MS : dayMs(points[0].date) - 7 * DAY_MS;
  const y = yAxis(points.map((p) => p.value));
  const gaps = breaks(points);
  const ticks = monthTicks(x0, x1, Number.isFinite(spanDays) ? spanDays : (x1 - x0) / DAY_MS);

  // A null in the middle of each long gap breaks the solid line; the draw hook dashes it.
  const xs = [], ys = [];
  points.forEach((p, k) => {
    if (gaps.some(([, b]) => b === k)) { xs.push((dayMs(points[k - 1].date) + dayMs(p.date)) / 2); ys.push(null); }
    xs.push(dayMs(p.date));
    ys.push(p.value);
  });

  const colors = { text: token('--text'), muted: token('--muted'), grid: token('--surface-2'), axis: token('--line'), bg: token('--bg') };
  const font = '11px system-ui, sans-serif';
  const toPx = (u, x, v) => [u.valToPos(x, 'x', true), u.valToPos(v, 'y', true)];

  const plot = new uPlot({
    width: box.clientWidth,
    height: HEIGHT_PX,
    legend: { show: false },
    cursor: { show: false },
    scales: { x: { time: false, range: [x0, x1] }, y: { range: [y.min, y.max] } },
    axes: [
      { stroke: colors.muted, font, grid: { show: false }, ticks: { stroke: colors.axis, size: 4 },
        splits: () => ticks.map((t) => t.at), values: () => ticks.map((t) => t.label) },
      { stroke: colors.muted, font, size: 64, grid: { stroke: colors.grid, width: 1 }, ticks: { show: false },
        splits: () => y.ticks, values: (u, splits) => splits.map((v) => `${num(v)} ${unit}`) },
    ],
    series: [{}, { stroke: colors.text, width: 2.5, spanGaps: false, points: { show: true, size: 7, fill: colors.text, stroke: colors.text } }],
    hooks: {
      draw: [(u) => {
        const { ctx } = u;
        ctx.save();
        ctx.strokeStyle = colors.muted;
        ctx.lineWidth = 2 * devicePixelRatio;
        ctx.setLineDash([4 * devicePixelRatio, 5 * devicePixelRatio]);
        for (const [a, b] of gaps) {
          ctx.beginPath();
          ctx.moveTo(...toPx(u, dayMs(points[a].date), points[a].value));
          ctx.lineTo(...toPx(u, dayMs(points[b].date), points[b].value));
          ctx.stroke();
        }
        if (selected != null) {
          const [px, py] = toPx(u, dayMs(points[selected].date), points[selected].value);
          ctx.setLineDash([]);
          ctx.lineWidth = 3 * devicePixelRatio;
          ctx.fillStyle = colors.bg;
          ctx.strokeStyle = colors.text;
          ctx.beginPath();
          ctx.arc(px, py, 6 * devicePixelRatio, 0, 2 * Math.PI);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }],
    },
  }, [xs, ys], box);

  plot.over.addEventListener('click', (e) => {
    const x = plot.posToVal(e.offsetX, 'x');
    let best = 0;
    points.forEach((p, k) => { if (Math.abs(dayMs(p.date) - x) < Math.abs(dayMs(points[best].date) - x)) best = k; });
    onPick(best);
  });
  const resize = new ResizeObserver(() => plot.setSize({ width: box.clientWidth, height: HEIGHT_PX }));
  resize.observe(box);
  return () => { resize.disconnect(); plot.destroy(); };
}
