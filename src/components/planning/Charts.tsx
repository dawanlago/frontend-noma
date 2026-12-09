import { useState } from "react";
import type { Num } from "@/lib/planning/calc";
import { fmtCompact, fmtMoney } from "@/lib/planning/format";

/*
 * Gráficos em SVG puro (o sistema não usa biblioteca de gráficos): barras agrupadas, barras horizontais
 * e linhas com meses faltando. Um eixo só, grade discreta, legenda para 2+ séries, rótulos diretos
 * só onde ajudam e dica ao passar o mouse/tocar. Textos sempre na cor do texto, nunca na da série.
 */

export interface Series {
  label: string;
  color: string;
  values: Num[];
  dashed?: boolean;
  area?: boolean;
}

const isNum = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

function niceScale(min: number, max: number) {
  const lo = Math.min(0, min);
  const hi = Math.max(0, max);
  const span = hi - lo || 1;
  const step = 10 ** Math.floor(Math.log10(span / 4));
  const nice = [1, 2, 2.5, 5, 10].map((m) => m * step).find((s) => span / s <= 5) || step * 10;
  const low = Math.floor(lo / nice) * nice;
  const high = Math.ceil(hi / nice) * nice;
  return { lo: low, hi: high > low ? high : low + nice, step: nice };
}

export function Legend({ series }: { series: { label: string; color: string; dashed?: boolean }[] }) {
  if (series.length < 2) return null;
  return (
    <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-charcoal/65">
      {series.map((item) => (
        <li key={item.label} className="inline-flex items-center gap-1.5">
          <span
            aria-hidden
            className="inline-block h-2.5 w-3.5 rounded-sm"
            style={item.dashed ? { border: `2px dashed ${item.color}` } : { background: item.color }}
          />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

function Tip({ x, y, width, lines }: { x: number; y: number; width: number; lines: string[] }) {
  const w = Math.max(...lines.map((line) => line.length)) * 6.4 + 16;
  const left = Math.min(Math.max(4, x - w / 2), width - w - 4);
  return (
    <g pointerEvents="none">
      <rect x={left} y={Math.max(2, y - 14 - lines.length * 15)} width={w} height={lines.length * 15 + 8} rx={8} fill="hsl(var(--c-surface))" stroke="hsl(var(--c-ink) / .15)" />
      {lines.map((line, index) => (
        <text key={index} x={left + 8} y={Math.max(2, y - 14 - lines.length * 15) + 17 + index * 15} fontSize={11.5} fill="hsl(var(--c-ink))" fontWeight={index === 0 ? 700 : 400}>
          {line}
        </text>
      ))}
    </g>
  );
}

/** Barras verticais agrupadas por categoria (ex.: receita e EBITDA por trimestre). */
export function BarChart({ categories, series, height = 220, label }: { categories: string[]; series: Series[]; height?: number; label: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const width = 520;
  const pad = { l: 52, r: 8, t: 22, b: 26 };
  const values = series.flatMap((item) => item.values.filter(isNum));
  const { lo, hi, step } = niceScale(Math.min(...values, 0), Math.max(...values, 0));
  const y = (value: number) => pad.t + ((hi - value) / (hi - lo)) * (height - pad.t - pad.b);
  const band = (width - pad.l - pad.r) / categories.length;
  const barW = Math.min(36, (band * 0.7) / series.length);
  const ticks = [];
  for (let t = lo; t <= hi + 1e-9; t += step) ticks.push(t);
  return (
    <figure>
      <Legend series={series} />
      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label={label} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? "hsl(var(--c-ink) / .25)" : "var(--pl-grid)"} />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize={10.5} fill="hsl(var(--c-ink) / .55)">
              {fmtCompact(t, false)}
            </text>
          </g>
        ))}
        {categories.map((category, ci) => {
          const x0 = pad.l + ci * band + (band - barW * series.length - 2 * (series.length - 1)) / 2;
          return (
            <g key={category} onMouseEnter={() => setHover(ci)} onClick={() => setHover(ci)}>
              <rect x={pad.l + ci * band} y={pad.t} width={band} height={height - pad.t - pad.b} fill={hover === ci ? "hsl(var(--c-ink) / .04)" : "transparent"} />
              {series.map((item, si) => {
                const value = item.values[ci];
                if (!isNum(value)) return null;
                const top = y(Math.max(0, value));
                const h = Math.max(1, Math.abs(y(value) - y(0)));
                return <rect key={item.label} x={x0 + si * (barW + 2)} y={top} width={barW} height={h} rx={4} fill={item.color} />;
              })}
              <text x={pad.l + ci * band + band / 2} y={height - 8} textAnchor="middle" fontSize={11} fill="hsl(var(--c-ink) / .65)">
                {category}
              </text>
            </g>
          );
        })}
        {hover !== null ? (
          <Tip
            x={pad.l + hover * band + band / 2}
            y={y(Math.max(...series.map((item) => item.values[hover]).filter(isNum), 0))}
            width={width}
            lines={[categories[hover], ...series.map((item) => `${item.label}: ${fmtMoney(item.values[hover])}`)]}
          />
        ) : null}
      </svg>
    </figure>
  );
}

/** Barras horizontais com valor e % do total (ex.: "Para onde vai a receita"). */
export function HBarChart({ items, total, label }: { items: { label: string; value: number; highlight?: boolean }[]; total: number; label: string }) {
  const max = Math.max(...items.map((item) => Math.abs(item.value)), 1);
  return (
    <ul aria-label={label} className="space-y-2.5">
      {items.map((item) => (
        <li key={item.label} title={`${item.label}: ${fmtMoney(item.value)}`}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-[12.5px]">
            <span className="min-w-0 truncate text-charcoal/75">{item.label}</span>
            <span className="shrink-0 font-semibold tabular-nums text-charcoal" data-money>
              {fmtCompact(item.value)} <span className="font-normal text-charcoal/50">· {total ? ((item.value / total) * 100).toFixed(1).replace(".", ",") : "0"}%</span>
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-charcoal/[0.06]">
            <div
              className="h-full rounded-full"
              style={{ width: `${Math.max(0, (item.value / max) * 100)}%`, background: item.highlight ? COLORS_PROFIT : "hsl(var(--c-ink) / .35)" }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
const COLORS_PROFIT = "var(--pl-profit)";

/** Linhas mês a mês; meses sem valor ficam sem ponto (a linha só liga meses com dado). */
export function LineChart({ labels, series, height = 220, label }: { labels: string[]; series: Series[]; height?: number; label: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const width = 520;
  const pad = { l: 52, r: 10, t: 22, b: 26 };
  const values = series.flatMap((item) => item.values.filter(isNum));
  const { lo, hi, step } = niceScale(values.length ? Math.min(...values) : 0, values.length ? Math.max(...values) : 1);
  const x = (index: number) => pad.l + (index * (width - pad.l - pad.r)) / Math.max(1, labels.length - 1);
  const y = (value: number) => pad.t + ((hi - value) / (hi - lo || 1)) * (height - pad.t - pad.b);
  const ticks = [];
  for (let t = lo; t <= hi + 1e-9; t += step) ticks.push(t);
  return (
    <figure>
      <Legend series={series} />
      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label={label} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? "hsl(var(--c-ink) / .25)" : "var(--pl-grid)"} />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize={10.5} fill="hsl(var(--c-ink) / .55)">
              {fmtCompact(t, false)}
            </text>
          </g>
        ))}
        {labels.map((item, index) => (
          <text key={item} x={x(index)} y={height - 8} textAnchor="middle" fontSize={10.5} fill="hsl(var(--c-ink) / .6)">
            {item}
          </text>
        ))}
        {hover !== null ? <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={height - pad.b} stroke="hsl(var(--c-ink) / .25)" /> : null}
        {series.map((item) => {
          // Segmentos contínuos (meses vazios quebram a linha).
          const segments: { i: number; v: number }[][] = [];
          let current: { i: number; v: number }[] = [];
          item.values.forEach((value, index) => {
            if (isNum(value)) current.push({ i: index, v: value });
            else if (current.length) {
              segments.push(current);
              current = [];
            }
          });
          if (current.length) segments.push(current);
          return (
            <g key={item.label}>
              {item.area
                ? segments.map((seg, index) => (
                    <path
                      key={`a${index}`}
                      d={`M${x(seg[0].i)},${y(Math.max(lo, 0))} ${seg.map((p) => `L${x(p.i)},${y(p.v)}`).join(" ")} L${x(seg[seg.length - 1].i)},${y(Math.max(lo, 0))} Z`}
                      fill={item.color}
                      opacity={0.14}
                    />
                  ))
                : null}
              {segments.map((seg, index) => (
                <path
                  key={index}
                  d={seg.map((p, k) => `${k ? "L" : "M"}${x(p.i)},${y(p.v)}`).join(" ")}
                  fill="none"
                  stroke={item.color}
                  strokeWidth={2}
                  strokeDasharray={item.dashed ? "5 4" : undefined}
                  strokeLinejoin="round"
                />
              ))}
              {item.values.map((value, index) =>
                isNum(value) && (hover === index || segments.some((seg) => seg.length === 1 && seg[0].i === index) || index === item.values.length - 1) ? (
                  <circle key={index} cx={x(index)} cy={y(value)} r={4} fill={item.color} stroke="hsl(var(--c-surface))" strokeWidth={2} />
                ) : null,
              )}
            </g>
          );
        })}
        {labels.map((_, index) => (
          <rect
            key={index}
            x={x(index) - (width - pad.l - pad.r) / (labels.length - 1) / 2}
            y={pad.t}
            width={(width - pad.l - pad.r) / Math.max(1, labels.length - 1)}
            height={height - pad.t - pad.b}
            fill="transparent"
            onMouseEnter={() => setHover(index)}
            onClick={() => setHover(index)}
          />
        ))}
        {hover !== null ? (
          <Tip
            x={x(hover)}
            y={pad.t + 70}
            width={width}
            lines={[labels[hover], ...series.map((item) => `${item.label}: ${isNum(item.values[hover]) ? fmtMoney(item.values[hover]) : "sem dado"}`)]}
          />
        ) : null}
      </svg>
    </figure>
  );
}
