// Small, dependency-free SVG charts. They read colours from CSS tokens so
// both themes stay consistent, and every chart has a text alternative.
import { useMemo, useRef, useState } from 'react';
import { inr, inrCompact } from '../../utils/format';

function niceMax(v) {
  if (v <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / exp;
  const nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nf * exp;
}

/**
 * Area / line chart with hover crosshair.
 * data: [{ label, value, sub? }]
 */
export function AreaChart({ data, height = 220, color = 'var(--chart-1)', format = inr, compare, ariaLabel }) {
  const ref = useRef(null);
  const [hover, setHover] = useState(null);
  const W = 720;
  const H = height;
  const pad = { t: 12, r: 8, b: 26, l: 48 };
  const max = niceMax(Math.max(...data.map((d) => d.value), ...(compare || []).map((d) => d.value), 1) * 1.08);
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const x = (i) => pad.l + (data.length <= 1 ? iw / 2 : (i / (data.length - 1)) * iw);
  const y = (v) => pad.t + ih - (v / max) * ih;

  const path = useMemo(() => {
    if (!data.length) return '';
    // Monotone-ish smoothing with cubic segments.
    return data.reduce((acc, d, i) => {
      const px = x(i);
      const py = y(d.value);
      if (i === 0) return `M${px},${py}`;
      const cx = (x(i - 1) + px) / 2;
      return `${acc} C${cx},${y(data[i - 1].value)} ${cx},${py} ${px},${py}`;
    }, '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, max]);
  const cmpPath = useMemo(() => {
    if (!compare?.length) return '';
    return compare.map((d, i) => `${i ? 'L' : 'M'}${x(i)},${y(d.value)}`).join(' ');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compare, max]);

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const step = Math.max(1, Math.ceil(data.length / 8));
  const gid = `g${Math.random().toString(36).slice(2, 7)}`;

  const onMove = (e) => {
    const r = ref.current.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - pad.l) / iw) * (data.length - 1));
    setHover(Math.max(0, Math.min(data.length - 1, i)));
  };

  return (
    <div className="chart" style={{ position: 'relative' }}>
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        height={H}
        preserveAspectRatio="none"
        role="img"
        aria-label={ariaLabel}
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
        style={{ display: 'block', overflow: 'visible' }}
      >
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.22" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--chart-grid)" strokeDasharray={i ? '3 4' : ''} vectorEffect="non-scaling-stroke" />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize="10.5" fill="var(--text-tertiary)" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {inrCompact(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) =>
          i % step === 0 || i === data.length - 1 ? (
            <text key={i} x={x(i)} y={H - 6} textAnchor="middle" fontSize="10.5" fill="var(--text-tertiary)">
              {d.label}
            </text>
          ) : null
        )}
        {cmpPath && <path d={cmpPath} fill="none" stroke="var(--text-tertiary)" strokeOpacity="0.5" strokeDasharray="4 4" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />}
        {path && (
          <>
            <path d={`${path} L${x(data.length - 1)},${pad.t + ih} L${x(0)},${pad.t + ih} Z`} fill={`url(#${gid})`} />
            <path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </>
        )}
        {hover != null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} stroke="var(--border-strong)" vectorEffect="non-scaling-stroke" />
            <circle cx={x(hover)} cy={y(data[hover].value)} r="4" fill="var(--surface)" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </g>
        )}
      </svg>
      {hover != null && (
        <div
          className="chart-tip"
          style={{ left: `${(x(hover) / W) * 100}%`, top: 0, transform: `translateX(${x(hover) / W > 0.75 ? '-105%' : '8px'})` }}
        >
          <div className="caps">{data[hover].full || data[hover].label}</div>
          <div className="num strong">{format(data[hover].value)}</div>
          {data[hover].sub && <div className="subtle" style={{ fontSize: 'var(--text-xs)' }}>{data[hover].sub}</div>}
          {compare?.[hover] && <div className="subtle num" style={{ fontSize: 'var(--text-xs)' }}>Prev: {format(compare[hover].value)}</div>}
        </div>
      )}
    </div>
  );
}

/** Vertical bars, e.g. sales by weekday or hour. */
export function BarChart({ data, height = 180, color = 'var(--chart-1)', format = inr, highlightLast, ariaLabel }) {
  const [hover, setHover] = useState(null);
  const max = niceMax(Math.max(...data.map((d) => d.value), 1));
  return (
    <div className="bars" style={{ height }} role="img" aria-label={ariaLabel}>
      {data.map((d, i) => {
        const h = (d.value / max) * 100;
        const active = hover === i || (hover == null && highlightLast && i === data.length - 1);
        return (
          <div key={i} className="bar-col" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <div className="bar-track">
              {hover === i && (
                <div className="bar-tip num">
                  {format(d.value)}
                  {d.sub && <span className="subtle"> · {d.sub}</span>}
                </div>
              )}
              <div className="bar" style={{ height: `${Math.max(h, d.value ? 2 : 0)}%`, background: color, opacity: active ? 1 : 0.55 }} />
            </div>
            <div className="bar-label">{d.label}</div>
          </div>
        );
      })}
    </div>
  );
}

/** Donut with centre total and a legend. */
export function Donut({ data, size = 148, thickness = 16, centerLabel, centerValue }) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="donut">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={data.map((d) => `${d.label} ${Math.round((d.value / total) * 100)}%`).join(', ')}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--bg-subtle)" strokeWidth={thickness} />
        {data.map((d, i) => {
          const len = (d.value / total) * c;
          const gap = data.length > 1 ? 2 : 0;
          const el = (
            <circle
              key={i}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={d.color}
              strokeWidth={thickness}
              strokeDasharray={`${Math.max(0, len - gap)} ${c}`}
              strokeDashoffset={-acc}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
              strokeLinecap="butt"
            />
          );
          acc += len;
          return el;
        })}
        <text x="50%" y="47%" textAnchor="middle" fontSize="11" fill="var(--text-tertiary)">{centerLabel}</text>
        <text x="50%" y="60%" textAnchor="middle" fontSize="16" fontWeight="600" fill="var(--text)" style={{ fontVariantNumeric: 'tabular-nums' }}>{centerValue}</text>
      </svg>
      <ul className="legend">
        {data.map((d) => (
          <li key={d.label}>
            <span className="swatch" style={{ background: d.color }} />
            <span className="grow">{d.label}</span>
            <span className="num muted">{Math.round((d.value / total) * 100)}%</span>
            {d.display && <span className="num strong" style={{ minWidth: 80, textAlign: 'right' }}>{d.display}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Horizontal ranked bars, e.g. top-selling medicines. */
export function RankList({ items, format = (v) => v, color = 'var(--chart-1)' }) {
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <ol className="rank-list">
      {items.map((it, i) => (
        <li key={it.key || it.label}>
          <span className="rank-i num">{i + 1}</span>
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="row-between">
              <span className="truncate strong" style={{ fontWeight: 'var(--weight-medium)' }}>{it.label}</span>
              <span className="num strong">{format(it.value)}</span>
            </div>
            <div className="row-between" style={{ marginTop: 4, gap: 10 }}>
              <div className="meter grow"><span style={{ width: `${(it.value / max) * 100}%`, background: color }} /></div>
              {it.sub && <span className="subtle num" style={{ fontSize: 'var(--text-xs)', minWidth: 64, textAlign: 'right' }}>{it.sub}</span>}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function Sparkline({ values, width = 84, height = 28, color = 'var(--chart-1)' }) {
  if (!values.length) return null;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * width},${height - 2 - ((v - min) / (max - min || 1)) * (height - 4)}`);
  return (
    <svg width={width} height={height} aria-hidden style={{ display: 'block' }}>
      <polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
