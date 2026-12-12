import React, {useRef, useState} from 'react';
import {Download, ImagePlus, RotateCcw} from 'lucide-react';
import {useAppStore} from '../store/useAppStore';
import {NumberStepper} from '../components/common/NumberStepper';
import {SliderNumberInput} from '../components/common/SliderNumberInput';
import {useViewportTouchGestures} from '../hooks/useViewportTouchGestures';
import type {CameraState} from '../utils/canvasViewportEngine';

type MockupCategory =
  | 'desktop'
  | 'laptop'
  | 'smartphone'
  | 'tablet'
  | 'browser'
  | 'social'
  | 'presentation';

const MOCKUP_TEMPLATES: Array<{
  id: MockupCategory;
  label: string;
  aspect: string;
}> = [
  {id: 'browser', label: 'Browser Window', aspect: '16/10'},
  {id: 'laptop', label: 'Laptop', aspect: '16/10'},
  {id: 'desktop', label: 'Desktop Monitor', aspect: '16/9'},
  {id: 'smartphone', label: 'Smartphone', aspect: '9/19'},
  {id: 'tablet', label: 'Tablet', aspect: '4/3'},
  {id: 'social', label: 'Social Post', aspect: '1/1'},
  {id: 'presentation', label: 'Presentation Slide', aspect: '16/9'},
];

export const MockupStudioWorkspace: React.FC = () => {
  const addToast = useAppStore((s) => s.addToast);

  const [category, setCategory] = useState<MockupCategory>('browser');
  const [imageSrc, setImageSrc] = useState<string>('');
  const [bgStyle, setBgStyle] = useState('#D8C8FF');
  const [frameColor, setFrameColor] = useState('#232634');
  const [padding, setPadding] = useState(40);
  const [shadowBlur, setShadowBlur] = useState(32);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [zoomImg, setZoomImg] = useState(1);
  const [stageCamera, setStageCamera] = useState<CameraState>({zoom: 1, panX: 0, panY: 0});
  const stageCameraRef = useRef(stageCamera);
  stageCameraRef.current = stageCamera;

  const stageRef = useRef<HTMLDivElement | null>(null);

  useViewportTouchGestures({
    viewportRef: stageRef,
    getCamera: () => stageCameraRef.current,
    onCameraChange: (next) => {
      stageCameraRef.current = next;
      setStageCamera(next);
    },
    minZoom: 0.5,
    maxZoom: 3,
  });

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setImageSrc(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleExportPng = async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 1000;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background
    ctx.fillStyle = bgStyle;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Compute frame box
    const padPx = padding * 2;
    let frameW = canvas.width - padPx * 2;
    let frameH = canvas.height - padPx * 2;

    if (category === 'smartphone') {
      frameW = 430;
      frameH = 840;
    } else if (category === 'tablet') {
      frameW = 920;
      frameH = 700;
    } else if (category === 'social') {
      frameW = 760;
      frameH = 760;
    }

    const fx = (canvas.width - frameW) / 2;
    const fy = (canvas.height - frameH) / 2;
    const radius = category === 'smartphone' ? 44 : 22;

    ctx.save();
    ctx.shadowColor = 'rgba(20, 22, 34, 0.32)';
    ctx.shadowBlur = shadowBlur * 1.5;
    ctx.shadowOffsetY = 18;
    ctx.fillStyle = frameColor;
    ctx.beginPath();
    ctx.roundRect(fx, fy, frameW, frameH, radius);
    ctx.fill();
    ctx.restore();

    // Inner screen area
    const bezel = category === 'smartphone' ? 18 : category === 'browser' ? 10 : 14;
    const headerH = category === 'browser' ? 42 : 0;
    const sx = fx + bezel;
    const sy = fy + bezel + headerH;
    const sw = frameW - bezel * 2;
    const sh = frameH - bezel * 2 - headerH;

    if (category === 'browser') {
      ctx.fillStyle = '#E9ECF2';
      ctx.beginPath();
      ctx.roundRect(fx + 6, fy + 6, frameW - 12, 36, [14, 14, 0, 0]);
      ctx.fill();
    }

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(sx, sy, sw, sh, Math.max(8, radius - 10));
    ctx.clip();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(sx, sy, sw, sh);

    if (imageSrc) {
      await new Promise<void>((resolve) => {
        const img = new window.Image();
        img.onload = () => {
          const scale = Math.max(sw / img.width, sh / img.height) * zoomImg;
          const dw = img.width * scale;
          const dh = img.height * scale;
          ctx.drawImage(img, sx + (sw - dw) / 2 + offsetX, sy + (sh - dh) / 2 + offsetY, dw, dh);
          resolve();
        };
        img.src = imageSrc;
      });
    }
    ctx.restore();

    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `creova-${category}-mockup.png`;
      a.click();
      URL.revokeObjectURL(url);
      addToast({type: 'success', title: 'Mockup PNG exported (1600×1000)'});
    }, 'image/png');
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 py-2">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Preview Stage */}
        <section className="lg:col-span-8 neu-surface rounded-3xl p-4 sm:p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
            <h2 className="font-display text-lg font-bold">Mockup Stage</h2>
            <div className="flex flex-wrap items-center gap-2">
              {(Math.abs(stageCamera.zoom - 1) > 0.02 ||
                Math.abs(stageCamera.panX) > 2 ||
                Math.abs(stageCamera.panY) > 2) && (
                <button
                  type="button"
                  data-testid="mockup-reset-view"
                  onClick={() => setStageCamera({zoom: 1, panX: 0, panY: 0})}
                  className="neu-btn flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold cursor-pointer"
                  title="Reset stage zoom and pan"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="font-mono-tabular">{Math.round(stageCamera.zoom * 100)}%</span>
                </button>
              )}
              <label className="neu-btn flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer">
                <ImagePlus className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>Insert Design</span>
                <input type="file" accept="image/*" onChange={handleUpload} className="sr-only" />
              </label>
              <button
                type="button"
                onClick={() => void handleExportPng()}
                className="neu-btn-accent flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export PNG</span>
              </button>
            </div>
          </div>

          <div
            ref={stageRef}
            data-testid="mockup-stage-viewport"
            onWheel={(e) => {
              if (!e.ctrlKey && !e.metaKey) return;
              e.preventDefault();
              const rect = stageRef.current?.getBoundingClientRect();
              if (!rect) return;
              const factor = e.deltaY < 0 ? 1.09 : 0.92;
              const cur = stageCameraRef.current;
              const nextZoom = Math.max(0.5, Math.min(3, cur.zoom * factor));
              const sx = e.clientX - rect.left;
              const sy = e.clientY - rect.top;
              const wx = (sx - cur.panX) / cur.zoom;
              const wy = (sy - cur.panY) / cur.zoom;
              setStageCamera({
                zoom: nextZoom,
                panX: sx - wx * nextZoom,
                panY: sy - wy * nextZoom,
              });
            }}
            className="relative neu-inset rounded-2xl min-h-[260px] sm:min-h-[420px] overflow-hidden transition-colors touch-none"
            style={{background: bgStyle}}
          >
            <div
              className="w-full min-h-[260px] sm:min-h-[420px] flex items-center justify-center"
              style={{
                padding: `clamp(14px, 4vw, ${padding}px)`,
                transform: `translate(${stageCamera.panX}px, ${stageCamera.panY}px) scale(${stageCamera.zoom})`,
                transformOrigin: '0 0',
              }}
            >
              {/* Device Shell */}
              <div
                className="relative overflow-hidden transition-shadow duration-75"
                style={{
                  backgroundColor: frameColor,
                  borderRadius: category === 'smartphone' ? '36px' : '18px',
                  padding: category === 'smartphone' ? '12px' : '10px',
                  width:
                    category === 'smartphone'
                      ? '240px'
                      : category === 'social'
                        ? '340px'
                        : category === 'tablet'
                          ? '480px'
                          : '100%',
                  maxWidth: 'min(100%, 640px)',
                  boxShadow: `0 18px ${shadowBlur}px rgba(24, 26, 40, 0.32)`,
                }}
              >
                {category === 'browser' && (
                  <div className="flex items-center gap-1.5 px-3 py-2 bg-white/90 rounded-t-xl border-b border-slate-200">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                    <span className="ml-3 text-[10px] text-slate-500 font-mono-tabular">
                      creova.studio/preview
                    </span>
                  </div>
                )}

                <div
                  className={`relative overflow-hidden bg-white flex items-center justify-center ${
                    category === 'browser' ? 'rounded-b-xl' : 'rounded-xl'
                  }`}
                  style={{
                    aspectRatio:
                      MOCKUP_TEMPLATES.find((t) => t.id === category)?.aspect ?? '16/10',
                  }}
                >
                  {imageSrc ? (
                    <img
                      src={imageSrc}
                      alt="Mockup artwork"
                      className="h-full w-full object-cover"
                      style={{
                        transform: `translate(${offsetX}px, ${offsetY}px) scale(${zoomImg})`,
                      }}
                    />
                  ) : (
                    <div className="text-center p-6 text-slate-500">
                      <p className="text-xs font-semibold">Drop or insert your artwork</p>
                      <p className="text-[11px] mt-1">
                        Supports screenshots, canvas exports, or brand visuals
                      </p>
                    </div>
                  )}
                </div>

                {category === 'laptop' && (
                  <div className="mx-auto mt-2 h-2 w-24 rounded-full bg-white/25" />
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Controls */}
        <section className="lg:col-span-4 neu-surface rounded-3xl p-5 space-y-4">
          <h3 className="font-display text-base font-bold">Frame & Scene</h3>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-2">
              Device Template
            </label>
            <div className="grid grid-cols-2 gap-2">
              {MOCKUP_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setCategory(tpl.id)}
                  className={`rounded-xl px-3 py-2 text-xs font-semibold text-left cursor-pointer ${
                    category === tpl.id
                      ? 'neu-inset text-[var(--accent)]'
                      : 'neu-surface-sm text-[var(--text-secondary)]'
                  }`}
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs mb-1">Backdrop Color</label>
              <div className="neu-inset-sm flex items-center gap-2 rounded-xl px-2.5 py-1.5">
                <input
                  type="color"
                  value={bgStyle}
                  onChange={(e) => setBgStyle(e.target.value)}
                  className="h-6 w-7 rounded border-0 bg-transparent cursor-pointer"
                />
                <span className="font-mono-tabular text-xs">{bgStyle}</span>
              </div>
            </div>
            <div>
              <label className="block text-xs mb-1">Frame Color</label>
              <div className="neu-inset-sm flex items-center gap-2 rounded-xl px-2.5 py-1.5">
                <input
                  type="color"
                  value={frameColor}
                  onChange={(e) => setFrameColor(e.target.value)}
                  className="h-6 w-7 rounded border-0 bg-transparent cursor-pointer"
                />
                <span className="font-mono-tabular text-xs">{frameColor}</span>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <SliderNumberInput
              label="Scene Padding"
              ariaLabel="Scene padding"
              unit="px"
              min={12}
              max={96}
              hardMin={0}
              value={padding}
              onChange={(val) => setPadding(Math.round(val))}
            />

            <SliderNumberInput
              label="Drop Shadow"
              ariaLabel="Drop shadow blur"
              unit="px"
              min={0}
              max={72}
              hardMin={0}
              value={shadowBlur}
              onChange={(val) => setShadowBlur(Math.round(val))}
            />

            <SliderNumberInput
              label="Artwork Scale"
              ariaLabel="Artwork scale percentage"
              unit="%"
              min={60}
              max={160}
              step={5}
              scale={100}
              hardMin={10}
              value={zoomImg}
              onChange={(val) => setZoomImg(val)}
            />

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] mb-1">Offset X</label>
                <NumberStepper
                  size="sm"
                  ariaLabel="Mockup offset X"
                  value={offsetX}
                  onChange={(val) => setOffsetX(val)}
                />
              </div>
              <div>
                <label className="block text-[11px] mb-1">Offset Y</label>
                <NumberStepper
                  size="sm"
                  ariaLabel="Mockup offset Y"
                  value={offsetY}
                  onChange={(val) => setOffsetY(val)}
                />
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
