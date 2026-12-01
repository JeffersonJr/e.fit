import { useId } from 'react';

export interface ChartPoint {
  label: string;
  value: number;
  sublabel?: string;
}

export function BarChart({
  data,
  unit = '',
  height = 160,
  emptyLabel = 'Sem dados no período',
}: {
  data: ChartPoint[];
  unit?: string;
  height?: number;
  emptyLabel?: string;
}) {
  if (data.length === 0) {
    return (
      <div
        style={{ height }}
        className="flex items-center justify-center rounded-2xl border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)]"
      >
        {emptyLabel}
      </div>
    );
  }

  const maxVal = Math.max(...data.map((d) => d.value), 1);

  return (
    <div className="space-y-2">
      <div
        style={{ height }}
        className="flex items-end gap-2 rounded-2xl bg-[var(--bg-elevated)] px-3 pt-6 pb-2"
      >
        {data.map((point, idx) => {
          const pct = Math.max(4, Math.round((point.value / maxVal) * 100));
          return (
            <div
              key={`${point.label}-${idx}`}
              className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
            >
              <span className="tabular-nums text-[10px] font-bold text-[var(--text-secondary)]">
                {point.value > 0
                  ? `${Math.round(point.value)}${unit ? ` ${unit}` : ''}`
                  : '0'}
              </span>
              <div className="flex w-full flex-1 items-end justify-center">
                <div
                  title={`${point.label}: ${point.value}${unit ? ` ${unit}` : ''}`}
                  style={{ height: `${pct}%` }}
                  className="efit-gradient w-full max-w-[36px] rounded-t-lg transition-all duration-300 group-hover:opacity-90"
                />
              </div>
              <span className="w-full truncate text-center text-[10px] font-medium text-[var(--text-muted)]">
                {point.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function LineTrendChart({
  data,
  unit = '',
  height = 170,
  emptyLabel = 'Registre ao menos 1 ponto para visualizar a curva',
}: {
  data: ChartPoint[];
  unit?: string;
  height?: number;
  emptyLabel?: string;
}) {
  const gradId = useId();
  const areaGradId = useId();

  if (data.length === 0) {
    return (
      <div
        style={{ height }}
        className="flex items-center justify-center rounded-2xl border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)]"
      >
        {emptyLabel}
      </div>
    );
  }

  const width = 420;
  const padX = 24;
  const padY = 22;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const values = data.map((d) => d.value);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const range = maxVal - minVal || 1;

  const coords = data.map((d, idx) => {
    const x =
      data.length === 1
        ? width / 2
        : padX + (idx / (data.length - 1)) * innerW;
    const y = padY + innerH - ((d.value - minVal) / range) * innerH;
    return { x, y, point: d };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(
          height - padY
        ).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(height - padY).toFixed(1)} Z`
      : '';

  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-2xl bg-[var(--bg-elevated)] p-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full"
          role="img"
          aria-label="Gráfico de tendência"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#0EA5E9" />
            </linearGradient>
            <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10B981" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#0EA5E9" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Linhas de referência horizontais */}
          <line
            x1={padX}
            y1={padY}
            x2={width - padX}
            y2={padY}
            stroke="currentColor"
            strokeOpacity="0.08"
            strokeDasharray="4 4"
          />
          <line
            x1={padX}
            y1={height - padY}
            x2={width - padX}
            y2={height - padY}
            stroke="currentColor"
            strokeOpacity="0.08"
            strokeDasharray="4 4"
          />

          {areaPath && <path d={areaPath} fill={`url(#${areaGradId})`} />}
          {coords.length > 1 && (
            <path
              d={linePath}
              fill="none"
              stroke={`url(#${gradId})`}
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {coords.map((c, idx) => (
            <g key={`${c.point.label}-${idx}`}>
              <circle
                cx={c.x}
                cy={c.y}
                r="4.5"
                fill="#10B981"
                stroke="#09090B"
                strokeWidth="2"
              />
              <text
                x={c.x}
                y={c.y - 9}
                textAnchor="middle"
                className="fill-[var(--text-primary)] text-[10px] font-bold"
              >
                {c.point.value}
                {unit ? ` ${unit}` : ''}
              </text>
            </g>
          ))}
        </svg>

        <div className="flex items-center justify-between px-3 pb-1 text-[10px] font-medium text-[var(--text-muted)]">
          <span>{data[0]?.label}</span>
          {data.length > 2 && (
            <span>{data[Math.floor(data.length / 2)]?.label}</span>
          )}
          {data.length > 1 && <span>{data[data.length - 1]?.label}</span>}
        </div>
      </div>
    </div>
  );
}
