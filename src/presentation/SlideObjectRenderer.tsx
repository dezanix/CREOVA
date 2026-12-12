import React from 'react';
import type {SlideElement} from '../types/creova';
import {sanitizeSvgContent} from '../utils/sanitize';
import {ChartRenderer} from './ChartRenderer';
import {buildDiagramSvg} from './presentationCatalog';

interface SlideObjectRendererProps {
  element: SlideElement;
  isEditing?: boolean;
  isPreview?: boolean;
  onTextChange?: (nextText: string) => void;
  onBlurText?: () => void;
  onCellChange?: (rowIdx: number, colIdx: number, value: string) => void;
}

export const SlideObjectRenderer: React.FC<SlideObjectRendererProps> = ({
  element,
  isEditing = false,
  isPreview = false,
  onTextChange,
  onBlurText,
  onCellChange,
}) => {
  if (element.hidden) return null;

  if (element.kind === 'text') {
    const lines = (element.text ?? '').split('\n');
    const pad = element.paddingPx ?? 8;
    const indent = element.indentPx ?? 0;
    const justifyMap = {
      top: 'flex-start',
      middle: 'center',
      bottom: 'flex-end',
    } as const;

    return (
      <div
        className="h-full w-full flex flex-col overflow-hidden"
        style={{
          justifyContent: justifyMap[element.verticalAlign ?? 'top'],
          padding: `${pad}px`,
          paddingLeft: `${pad + indent}px`,
          backgroundColor: element.fill || 'transparent',
          border:
            element.stroke && (element.strokeWidth ?? 0) > 0
              ? `${element.strokeWidth}px solid ${element.stroke}`
              : 'none',
          borderRadius: `${element.borderRadius ?? 8}px`,
          boxShadow: element.shadow || 'none',
          fontFamily: element.fontFamily ? `"${element.fontFamily}", sans-serif` : 'Outfit, sans-serif',
          fontSize: `${element.fontSize ?? 24}px`,
          fontWeight: element.fontWeight ?? '600',
          fontStyle: element.fontStyle ?? 'normal',
          textDecoration: [
            element.underline ? 'underline' : '',
            element.strikethrough ? 'line-through' : '',
          ]
            .filter(Boolean)
            .join(' ') || 'none',
          color: element.color ?? '#0F172A',
          textAlign: element.textAlign ?? 'left',
          lineHeight: element.lineHeight ?? 1.35,
          letterSpacing: element.letterSpacing ? `${element.letterSpacing}px` : undefined,
          textShadow: element.textShadow || undefined,
          whiteSpace: element.wrapText === false ? 'nowrap' : 'pre-wrap',
        }}
      >
        {isEditing ? (
          <textarea
            autoFocus
            value={element.text ?? ''}
            onChange={(e) => onTextChange?.(e.target.value)}
            onBlur={() => onBlurText?.()}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation();
                onBlurText?.();
              }
            }}
            onClick={(e) => e.stopPropagation()}
            className="h-full w-full resize-none bg-transparent outline-none"
            style={{
              fontFamily: 'inherit',
              fontSize: 'inherit',
              fontWeight: 'inherit',
              fontStyle: 'inherit',
              color: 'inherit',
              textAlign: 'inherit',
              lineHeight: 'inherit',
              letterSpacing: 'inherit',
            }}
          />
        ) : (
          <div className="w-full space-y-1">
            {lines.map((line, i) => {
              const prefix =
                element.listType === 'bullet'
                  ? '• '
                  : element.listType === 'numbered'
                    ? `${i + 1}. `
                    : '';
              const inner = (
                <span
                  style={{
                    backgroundColor:
                      element.highlightColor && element.highlightColor !== 'transparent'
                        ? element.highlightColor
                        : undefined,
                    padding:
                      element.highlightColor && element.highlightColor !== 'transparent'
                        ? '1px 4px'
                        : undefined,
                    borderRadius: element.highlightColor ? '4px' : undefined,
                  }}
                >
                  {prefix}
                  {line || ' '}
                </span>
              );

              return (
                <div
                  key={i}
                  style={{
                    marginBottom:
                      i < lines.length - 1 && element.paragraphSpacing
                        ? `${element.paragraphSpacing}px`
                        : undefined,
                  }}
                >
                  {element.hyperlink && isPreview ? (
                    <a
                      href={element.hyperlink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline decoration-dotted"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {inner}
                    </a>
                  ) : (
                    inner
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (element.kind === 'image') {
    const filterStr = [
      `brightness(${100 + (element.brightness ?? 0)}%)`,
      `contrast(${100 + (element.contrast ?? 0)}%)`,
      `saturate(${100 + (element.saturation ?? 0)}%)`,
      element.blur ? `blur(${element.blur}px)` : '',
      element.grayscale ? 'grayscale(100%)' : '',
    ]
      .filter(Boolean)
      .join(' ');
    const scaleX = (element.flipX ? -1 : 1) * (element.cropZoom ?? 1);
    const scaleY = (element.flipY ? -1 : 1) * (element.cropZoom ?? 1);

    return (
      <div
        className="h-full w-full overflow-hidden"
        style={{
          borderRadius: `${element.borderRadius ?? 12}px`,
          border:
            element.stroke && (element.strokeWidth ?? 0) > 0
              ? `${element.strokeWidth}px solid ${element.stroke}`
              : 'none',
          boxShadow: element.shadow || 'none',
        }}
      >
        {element.src ? (
          <img
            src={element.src}
            alt={element.name}
            draggable={false}
            className="h-full w-full pointer-events-none select-none"
            style={{
              objectFit: element.fitMode ?? 'cover',
              objectPosition: `${50 + (element.cropX ?? 0)}% ${50 + (element.cropY ?? 0)}%`,
              transform: `scale(${scaleX}, ${scaleY})`,
              filter: filterStr,
            }}
          />
        ) : (
          <div className="h-full w-full flex items-center justify-center bg-slate-200 text-xs text-slate-500">
            No Image
          </div>
        )}
      </div>
    );
  }

  if (element.kind === 'chart' && element.chart) {
    return (
      <div className="h-full w-full" style={{boxShadow: element.shadow || 'none'}}>
        <ChartRenderer chart={element.chart} width={Math.max(200, element.w)} height={Math.max(140, element.h)} />
      </div>
    );
  }

  if (element.kind === 'table' && element.table) {
    const tbl = element.table;
    return (
      <div
        className="h-full w-full overflow-hidden rounded-xl"
        style={{
          border: `1px solid ${tbl.borderColor}`,
          boxShadow: element.shadow || '0 6px 18px rgba(15,23,42,0.06)',
        }}
      >
        <table className="h-full w-full border-collapse table-fixed" style={{fontSize: `${tbl.fontSize}px`}}>
          <tbody>
            {tbl.rows.map((row, ri) => (
              <tr key={ri}>
                {row.map((cell, ci) => {
                  const isHeader = ri === 0;
                  return (
                    <td
                      key={ci}
                      style={{
                        backgroundColor: isHeader ? tbl.headerBg : tbl.cellBg,
                        color: isHeader ? tbl.headerColor : tbl.cellColor,
                        border: `1px solid ${tbl.borderColor}`,
                        fontWeight: isHeader ? 700 : 500,
                        padding: '6px 10px',
                      }}
                    >
                      {!isPreview && onCellChange ? (
                        <input
                          type="text"
                          value={cell}
                          onChange={(e) => onCellChange(ri, ci, e.target.value)}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => e.stopPropagation()}
                          className="w-full bg-transparent outline-none"
                          style={{color: 'inherit', fontWeight: 'inherit', fontSize: 'inherit'}}
                        />
                      ) : (
                        <span className="block truncate">{cell}</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (element.kind === 'media') {
    return (
      <div
        className="h-full w-full overflow-hidden rounded-2xl bg-slate-900 flex flex-col items-center justify-center p-2"
        style={{boxShadow: element.shadow || '0 10px 24px rgba(15,23,42,0.16)'}}
      >
        {element.mediaType === 'audio' ? (
          <div className="w-full px-3 space-y-2 text-center text-white">
            <div className="text-xs font-semibold truncate">{element.name}</div>
            <audio
              src={element.src}
              controls
              autoPlay={Boolean(isPreview && element.autoplay)}
              loop={Boolean(element.loop)}
              onPointerDown={(e) => e.stopPropagation()}
              className="w-full"
            />
          </div>
        ) : (
          <video
            src={element.src}
            controls
            autoPlay={Boolean(isPreview && element.autoplay)}
            loop={Boolean(element.loop)}
            muted={Boolean(element.autoplay && element.volume === 0)}
            onPointerDown={(e) => e.stopPropagation()}
            className="h-full w-full object-contain rounded-xl"
          />
        )}
      </div>
    );
  }

  if (element.kind === 'diagram') {
    const svg = sanitizeSvgContent(
      buildDiagramSvg(
        element.diagramType || 'process',
        element.diagramNodes || ['Discover', 'Design', 'Build'],
        element.fill || '#8174D9',
        element.color || '#1E293B'
      )
    );
    return (
      <div
        className="h-full w-full flex items-center justify-center"
        dangerouslySetInnerHTML={{__html: svg}}
      />
    );
  }

  if (element.kind === 'svg' && element.svgMarkup) {
    const clean = sanitizeSvgContent(element.svgMarkup);
    return (
      <div
        className="h-full w-full flex items-center justify-center [&>svg]:w-full [&>svg]:h-full"
        dangerouslySetInnerHTML={{__html: clean}}
      />
    );
  }

  // Vector Shapes, Connectors, Arrows, Flowcharts, Callouts
  const fill = element.fill ?? '#8174D9';
  const stroke = element.stroke ?? 'transparent';
  const sw = element.strokeWidth ?? 0;
  const shape = element.shapeType ?? 'rect';

  if (shape === 'rect' || shape === 'rounded-rect' || shape === 'badge') {
    const radius = shape === 'badge' ? 999 : shape === 'rect' ? element.borderRadius ?? 0 : element.borderRadius ?? 18;
    return (
      <div
        className="h-full w-full flex items-center justify-center px-3 text-center"
        style={{
          backgroundColor: fill,
          border: sw > 0 ? `${sw}px solid ${stroke}` : 'none',
          borderRadius: `${radius}px`,
          boxShadow: element.shadow || 'none',
          color: element.color ?? '#FFFFFF',
          fontWeight: '700',
          fontSize: `${element.fontSize ?? 14}px`,
        }}
      >
        {element.text || ''}
      </div>
    );
  }

  if (shape === 'circle' || shape === 'ellipse') {
    return (
      <div
        className="h-full w-full flex items-center justify-center text-center px-3"
        style={{
          backgroundColor: fill,
          border: sw > 0 ? `${sw}px solid ${stroke}` : 'none',
          borderRadius: '9999px',
          boxShadow: element.shadow || 'none',
          color: element.color ?? '#FFFFFF',
          fontWeight: '700',
        }}
      >
        {element.text || ''}
      </div>
    );
  }

  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="h-full w-full overflow-visible"
      style={{filter: element.shadow ? 'drop-shadow(0 6px 12px rgba(15,23,42,0.16))' : undefined}}
    >
      {shape === 'triangle' && (
        <polygon points="50,6 94,92 6,92" fill={fill} stroke={stroke} strokeWidth={sw} />
      )}
      {(shape === 'diamond' || shape === 'flowchart-decision') && (
        <polygon points="50,4 96,50 50,96 4,50" fill={fill} stroke={stroke} strokeWidth={sw} />
      )}
      {shape === 'pentagon' && (
        <polygon points="50,6 95,38 78,92 22,92 5,38" fill={fill} stroke={stroke} strokeWidth={sw} />
      )}
      {shape === 'hexagon' && (
        <polygon points="25,8 75,8 96,50 75,92 25,92 4,50" fill={fill} stroke={stroke} strokeWidth={sw} />
      )}
      {shape === 'star' && (
        <polygon
          points="50,6 62,36 95,38 69,59 78,92 50,74 22,92 31,59 5,38 38,36"
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
        />
      )}
      {shape === 'arrow-right' && (
        <polygon points="4,30 62,30 62,12 96,50 62,88 62,70 4,70" fill={fill} stroke={stroke} strokeWidth={sw} />
      )}
      {shape === 'arrow-left' && (
        <polygon points="96,30 38,30 38,12 4,50 38,88 38,70 96,70" fill={fill} stroke={stroke} strokeWidth={sw} />
      )}
      {shape === 'arrow-double' && (
        <polygon
          points="4,50 28,16 28,34 72,34 72,16 96,50 72,84 72,66 28,66 28,84"
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
        />
      )}
      {shape === 'callout' && (
        <path
          d="M8,10 H92 Q96,10 96,16 V68 Q96,74 92,74 H40 L22,92 L24,74 H8 Q4,74 4,68 V16 Q4,10 8,10 Z"
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
        />
      )}
      {shape === 'flowchart-process' && (
        <rect x="4" y="14" width="92" height="72" rx="6" fill={fill} stroke={stroke} strokeWidth={sw} />
      )}
      {shape === 'flowchart-terminator' && (
        <rect x="4" y="20" width="92" height="60" rx="30" fill={fill} stroke={stroke} strokeWidth={sw} />
      )}
      {shape === 'line' && (
        <line
          x1="2"
          y1="50"
          x2="98"
          y2="50"
          stroke={stroke && stroke !== 'transparent' ? stroke : fill}
          strokeWidth={Math.max(4, sw)}
          strokeLinecap="round"
        />
      )}
      {shape === 'connector' && (
        <g>
          <path
            d="M 4 80 L 50 80 L 50 20 L 92 20"
            fill="none"
            stroke={stroke && stroke !== 'transparent' ? stroke : fill}
            strokeWidth={Math.max(3, sw)}
            strokeLinecap="round"
          />
          <polygon points="98,20 84,10 84,30" fill={stroke && stroke !== 'transparent' ? stroke : fill} />
        </g>
      )}
    </svg>
  );
};
