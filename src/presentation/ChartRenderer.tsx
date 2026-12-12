import React from 'react';
import type {SlideChartConfig} from '../types/creova';

interface ChartRendererProps {
  chart: SlideChartConfig;
  width: number;
  height: number;
  textColor?: string;
}

export const ChartRenderer: React.FC<ChartRendererProps> = ({
  chart,
  width,
  height,
  textColor = '#1E293B',
}) => {
  const padL = 52;
  const padR = 24;
  const padT = chart.title ? 44 : 24;
  const padB = chart.showLegend ? 54 : 36;
  const plotW = Math.max(80, width - padL - padR);
  const plotH = Math.max(60, height - padT - padB);
  const cats = chart.categories.length ? chart.categories : ['A', 'B', 'C'];
  const series = chart.series.length
    ? chart.series
    : [{id: 's1', name: 'Series 1', color: '#8174D9', values: [10, 20, 30]}];

  const allVals = series.flatMap((s) => s.values);
  const maxVal = Math.max(10, ...allVals, 1);

  const renderGridlines = () => {
    if (!chart.showGridlines || chart.chartType === 'pie' || chart.chartType === 'doughnut' || chart.chartType === 'radar') {
      return null;
    }
    return [0, 0.25, 0.5, 0.75, 1].map((t, idx) => {
      const y = padT + plotH * (1 - t);
      const val = Math.round(maxVal * t);
      return (
        <g key={idx}>
          <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke="#CBD5E1" strokeWidth={1} strokeDasharray="3 3" />
          <text x={padL - 8} y={y + 4} textAnchor="end" fontSize={10} fill="#64748B">
            {val}
          </text>
        </g>
      );
    });
  };

  const renderPlot = () => {
    if (chart.chartType === 'pie' || chart.chartType === 'doughnut') {
      const firstSeries = series[0];
      const vals = cats.map((_, i) => Math.max(0, firstSeries?.values[i] ?? 0));
      const total = Math.max(1, vals.reduce((a, b) => a + b, 0));
      const cx = padL + plotW / 2;
      const cy = padT + plotH / 2;
      const outerR = Math.min(plotW, plotH) * 0.42;
      const innerR = chart.chartType === 'doughnut' ? outerR * 0.54 : 0;
      const palette = ['#8174D9', '#10B981', '#F59E0B', '#EC4899', '#38BDF8', '#6366F1'];

      let angleAcc = -Math.PI / 2;
      return (
        <g>
          {vals.map((v, i) => {
            const slice = (v / total) * Math.PI * 2;
            const start = angleAcc;
            const end = start + slice;
            angleAcc = end;
            const large = slice > Math.PI ? 1 : 0;
            const x1 = cx + Math.cos(start) * outerR;
            const y1 = cy + Math.sin(start) * outerR;
            const x2 = cx + Math.cos(end) * outerR;
            const y2 = cy + Math.sin(end) * outerR;

            let d: string;
            if (innerR > 0) {
              const ix1 = cx + Math.cos(end) * innerR;
              const iy1 = cy + Math.sin(end) * innerR;
              const ix2 = cx + Math.cos(start) * innerR;
              const iy2 = cy + Math.sin(start) * innerR;
              d = `M ${x1} ${y1} A ${outerR} ${outerR} 0 ${large} 1 ${x2} ${y2} L ${ix1} ${iy1} A ${innerR} ${innerR} 0 ${large} 0 ${ix2} ${iy2} Z`;
            } else {
              d = `M ${cx} ${cy} L ${x1} ${y1} A ${outerR} ${outerR} 0 ${large} 1 ${x2} ${y2} Z`;
            }

            const mid = start + slice / 2;
            const lx = cx + Math.cos(mid) * (outerR * 0.74);
            const ly = cy + Math.sin(mid) * (outerR * 0.74);

            return (
              <g key={i}>
                <path d={d} fill={palette[i % palette.length]} stroke="#FFFFFF" strokeWidth={2} />
                {chart.showLabels && slice > 0.25 && (
                  <text x={lx} y={ly + 4} textAnchor="middle" fontSize={11} fontWeight="700" fill="#FFFFFF">
                    {Math.round((v / total) * 100)}%
                  </text>
                )}
              </g>
            );
          })}
          {chart.chartType === 'doughnut' && (
            <text x={cx} y={cy + 6} textAnchor="middle" fontSize={16} fontWeight="800" fill={textColor}>
              {total}
            </text>
          )}
        </g>
      );
    }

    if (chart.chartType === 'radar') {
      const cx = padL + plotW / 2;
      const cy = padT + plotH / 2;
      const rMax = Math.min(plotW, plotH) * 0.4;
      const n = Math.max(3, cats.length);
      return (
        <g>
          {[0.25, 0.5, 0.75, 1].map((t, ringIdx) => (
            <polygon
              key={ringIdx}
              points={cats
                .map((_, i) => {
                  const a = (i / n) * Math.PI * 2 - Math.PI / 2;
                  return `${cx + Math.cos(a) * rMax * t},${cy + Math.sin(a) * rMax * t}`;
                })
                .join(' ')}
              fill="none"
              stroke="#CBD5E1"
              strokeWidth={1}
            />
          ))}
          {cats.map((cat, i) => {
            const a = (i / n) * Math.PI * 2 - Math.PI / 2;
            const lx = cx + Math.cos(a) * (rMax + 16);
            const ly = cy + Math.sin(a) * (rMax + 16);
            return (
              <g key={i}>
                <line x1={cx} y1={cy} x2={cx + Math.cos(a) * rMax} y2={cy + Math.sin(a) * rMax} stroke="#CBD5E1" />
                <text x={lx} y={ly + 4} textAnchor="middle" fontSize={11} fontWeight="600" fill={textColor}>
                  {cat}
                </text>
              </g>
            );
          })}
          {series.map((s) => {
            const pts = cats
              .map((_, i) => {
                const a = (i / n) * Math.PI * 2 - Math.PI / 2;
                const val = s.values[i] ?? 0;
                const rad = (val / maxVal) * rMax;
                return `${cx + Math.cos(a) * rad},${cy + Math.sin(a) * rad}`;
              })
              .join(' ');
            return (
              <polygon
                key={s.id}
                points={pts}
                fill={s.color}
                fillOpacity={0.28}
                stroke={s.color}
                strokeWidth={2.5}
              />
            );
          })}
        </g>
      );
    }

    if (chart.chartType === 'bar') {
      const groupH = plotH / cats.length;
      const barH = Math.max(8, (groupH * 0.72) / series.length);
      return (
        <g>
          {cats.map((cat, ci) => (
            <g key={ci}>
              <text
                x={padL - 8}
                y={padT + ci * groupH + groupH / 2 + 4}
                textAnchor="end"
                fontSize={11}
                fontWeight="600"
                fill={textColor}
              >
                {cat}
              </text>
              {series.map((s, si) => {
                const val = s.values[ci] ?? 0;
                const bw = (val / maxVal) * plotW;
                const by = padT + ci * groupH + groupH * 0.14 + si * barH;
                return (
                  <g key={s.id}>
                    <rect x={padL} y={by} width={Math.max(2, bw)} height={barH - 2} rx={4} fill={s.color} />
                    {chart.showLabels && (
                      <text x={padL + bw + 6} y={by + barH * 0.68} fontSize={10} fontWeight="600" fill={textColor}>
                        {val}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          ))}
        </g>
      );
    }

    if (chart.chartType === 'line' || chart.chartType === 'area' || chart.chartType === 'scatter') {
      const stepX = plotW / Math.max(1, cats.length - 1);
      return (
        <g>
          {cats.map((cat, ci) => (
            <text
              key={ci}
              x={padL + (cats.length === 1 ? plotW / 2 : ci * stepX)}
              y={padT + plotH + 18}
              textAnchor="middle"
              fontSize={11}
              fontWeight="600"
              fill={textColor}
            >
              {cat}
            </text>
          ))}
          {series.map((s) => {
            const coords = cats.map((_, ci) => ({
              x: padL + (cats.length === 1 ? plotW / 2 : ci * stepX),
              y: padT + plotH - ((s.values[ci] ?? 0) / maxVal) * plotH,
              val: s.values[ci] ?? 0,
            }));
            const linePath = coords.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
            const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${padT + plotH} L ${coords[0].x} ${padT + plotH} Z`;
            return (
              <g key={s.id}>
                {chart.chartType === 'area' && <path d={areaPath} fill={s.color} fillOpacity={0.22} />}
                {chart.chartType !== 'scatter' && (
                  <path d={linePath} fill="none" stroke={s.color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
                )}
                {coords.map((p, ci) => (
                  <g key={ci}>
                    <circle cx={p.x} cy={p.y} r={chart.chartType === 'scatter' ? 7 : 5} fill={s.color} stroke="#FFFFFF" strokeWidth={2} />
                    {chart.showLabels && (
                      <text x={p.x} y={p.y - 10} textAnchor="middle" fontSize={10} fontWeight="600" fill={textColor}>
                        {p.val}
                      </text>
                    )}
                  </g>
                ))}
              </g>
            );
          })}
        </g>
      );
    }

    // 'column' or 'combo'
    const groupW = plotW / cats.length;
    const colSeries = chart.chartType === 'combo' && series.length > 1 ? [series[0]] : series;
    const lineSeries = chart.chartType === 'combo' && series.length > 1 ? series.slice(1) : [];
    const barW = Math.max(10, (groupW * 0.66) / colSeries.length);

    return (
      <g>
        {cats.map((cat, ci) => (
          <g key={ci}>
            <text
              x={padL + ci * groupW + groupW / 2}
              y={padT + plotH + 18}
              textAnchor="middle"
              fontSize={11}
              fontWeight="600"
              fill={textColor}
            >
              {cat}
            </text>
            {colSeries.map((s, si) => {
              const val = s.values[ci] ?? 0;
              const bh = (val / maxVal) * plotH;
              const bx = padL + ci * groupW + groupW * 0.17 + si * barW;
              const by = padT + plotH - bh;
              return (
                <g key={s.id}>
                  <rect x={bx} y={by} width={Math.max(4, barW - 3)} height={Math.max(2, bh)} rx={5} fill={s.color} />
                  {chart.showLabels && (
                    <text x={bx + (barW - 3) / 2} y={by - 6} textAnchor="middle" fontSize={10} fontWeight="700" fill={textColor}>
                      {val}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        ))}

        {lineSeries.map((s) => {
          const pts = cats.map((_, ci) => ({
            x: padL + ci * groupW + groupW / 2,
            y: padT + plotH - ((s.values[ci] ?? 0) / maxVal) * plotH,
          }));
          const pathD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
          return (
            <g key={s.id}>
              <path d={pathD} fill="none" stroke={s.color} strokeWidth={3} />
              {pts.map((p, i) => (
                <circle key={i} cx={p.x} cy={p.y} r={5} fill={s.color} stroke="#FFFFFF" strokeWidth={2} />
              ))}
            </g>
          );
        })}
      </g>
    );
  };

  return (
    <svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`} className="select-none overflow-visible">
      <rect x={0} y={0} width={width} height={height} rx={16} fill="#FFFFFF" fillOpacity={0.92} />
      {chart.title && (
        <text x={20} y={28} fontSize={16} fontWeight="700" fill={textColor}>
          {chart.title}
        </text>
      )}
      {renderGridlines()}
      {renderPlot()}
      {chart.showLegend && (
        <g transform={`translate(${padL}, ${height - 16})`}>
          {series.map((s, idx) => (
            <g key={s.id} transform={`translate(${idx * 120}, 0)`}>
              <rect x={0} y={-9} width={10} height={10} rx={3} fill={s.color} />
              <text x={15} y={0} fontSize={11} fontWeight="600" fill={textColor}>
                {s.name}
              </text>
            </g>
          ))}
        </g>
      )}
    </svg>
  );
};
