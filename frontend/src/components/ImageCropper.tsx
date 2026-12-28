import React, { useRef, useState } from 'react';
import { Crop, Hand, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';

export interface CropRect {
  x: number; // 0..1 归一化坐标
  y: number;
  w: number;
  h: number;
}

interface ImageCropperProps {
  imageUrl: string;
  rect: CropRect | null;
  onChange: (rect: CropRect | null) => void;
  hint?: string;
}

export async function rotateImageToBlob(imageUrl: string, deltaDeg: 90 | -90): Promise<Blob> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('图片加载失败'));
    el.src = imageUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = img.naturalHeight;
  canvas.height = img.naturalWidth;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('浏览器不支持画布旋转');

  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((deltaDeg * Math.PI) / 180);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('生成旋转图片失败'))),
      'image/jpeg',
      0.92
    );
  });
}

export async function cropImageToBlob(imageUrl: string, rect: CropRect | null): Promise<Blob> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('图片加载失败'));
    el.src = imageUrl;
  });

  const sx = rect ? Math.round(rect.x * img.naturalWidth) : 0;
  const sy = rect ? Math.round(rect.y * img.naturalHeight) : 0;
  const sw = rect ? Math.max(20, Math.round(rect.w * img.naturalWidth)) : img.naturalWidth;
  const sh = rect ? Math.max(20, Math.round(rect.h * img.naturalHeight)) : img.naturalHeight;

  const canvas = document.createElement('canvas');
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('浏览器不支持画布裁剪');
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('生成裁剪图失败'))),
      'image/jpeg',
      0.92
    );
  });
}

const ZOOM_STEPS = [1, 1.5, 2, 2.5, 3];

export const ImageCropper: React.FC<ImageCropperProps> = ({ imageUrl, rect, onChange, hint }) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const imageLayerRef = useRef<HTMLDivElement | null>(null);

  const [zoom, setZoom] = useState<number>(1);
  // 放大时默认进入「移动图片」模式，手指/鼠标可直接滑动定位，再切回「框选」
  const [panMode, setPanMode] = useState<boolean>(false);
  const [dragging, setDragging] = useState(false);
  const [startPt, setStartPt] = useState<{ x: number; y: number } | null>(null);
  const [mousePanStart, setMousePanStart] = useState<{
    x: number;
    y: number;
    sl: number;
    st: number;
  } | null>(null);

  const getRelPoint = (clientX: number, clientY: number) => {
    const el = imageLayerRef.current;
    if (!el) return { x: 0, y: 0 };
    const box = el.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (clientX - box.left) / box.width));
    const y = Math.min(1, Math.max(0, (clientY - box.top) / box.height));
    return { x, y };
  };

  const handleZoomStep = (dir: 1 | -1) => {
    const idx = ZOOM_STEPS.indexOf(zoom);
    const nextIdx = Math.min(ZOOM_STEPS.length - 1, Math.max(0, (idx === -1 ? 0 : idx) + dir));
    const nextZoom = ZOOM_STEPS[nextIdx];
    const wasBase = zoom === 1;
    setZoom(nextZoom);
    if (nextZoom === 1) {
      setPanMode(false);
    } else if (wasBase && dir > 0) {
      // 刚从 100% 放大时，自动切到「移动图片」，方便手指先拖到目标位置
      setPanMode(true);
    }
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (panMode && zoom > 1) {
      // 触摸屏下直接交给浏览器原生惯性滚动，最丝滑；鼠标下支持按住拖动画布
      if (e.pointerType === 'mouse') {
        const vp = viewportRef.current;
        if (!vp) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setMousePanStart({ x: e.clientX, y: e.clientY, sl: vp.scrollLeft, st: vp.scrollTop });
      }
      return;
    }

    // 非主触点忽略，防止多指误触发画框
    if (!e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getRelPoint(e.clientX, e.clientY);
    setStartPt(pt);
    setDragging(true);
    onChange({ x: pt.x, y: pt.y, w: 0, h: 0 });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (panMode && mousePanStart && e.pointerType === 'mouse') {
      const vp = viewportRef.current;
      if (!vp) return;
      vp.scrollLeft = mousePanStart.sl - (e.clientX - mousePanStart.x);
      vp.scrollTop = mousePanStart.st - (e.clientY - mousePanStart.y);
      return;
    }
    if (!dragging || !startPt || !e.isPrimary) return;
    const pt = getRelPoint(e.clientX, e.clientY);
    const x = Math.min(startPt.x, pt.x);
    const y = Math.min(startPt.y, pt.y);
    const w = Math.abs(pt.x - startPt.x);
    const h = Math.abs(pt.y - startPt.y);
    onChange({ x, y, w, h });
  };

  const handlePointerUp = () => {
    if (mousePanStart) {
      setMousePanStart(null);
      return;
    }
    if (!dragging) return;
    setDragging(false);
    setStartPt(null);
    if (rect && (rect.w < 0.02 || rect.h < 0.02)) {
      onChange(null);
    }
  };

  const isPanningActive = panMode && zoom > 1;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
        <span className="inline-flex items-center gap-1.5">
          {isPanningActive ? (
            <Hand className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
          ) : (
            <Crop className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
          )}
          <span>
            {isPanningActive
              ? '当前为「移动图片」模式：用手指滑动到目标位置后，点「框选」即可精准截取'
              : hint || '在图上拖动鼠标或手指，可框选单道错题（不框则默认识别整页）'}
          </span>
        </span>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* 放大/缩小控制 */}
          <div className="inline-flex items-center rounded-lg border border-zinc-200 bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => handleZoomStep(-1)}
              disabled={zoom <= ZOOM_STEPS[0]}
              className="h-8 px-2.5 text-zinc-600 hover:bg-zinc-50 disabled:opacity-40 transition"
              title="缩小"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPanMode(false);
              }}
              className="h-8 px-2 text-[11px] font-medium text-zinc-700 border-x border-zinc-200 hover:bg-zinc-50 min-w-[46px]"
              title="点击恢复 100%"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => handleZoomStep(1)}
              disabled={zoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1]}
              className="h-8 px-2.5 text-zinc-600 hover:bg-zinc-50 disabled:opacity-40 transition"
              title="放大便于精准框选"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          {rect && (
            <button
              type="button"
              onClick={() => onChange(null)}
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              清除选框
            </button>
          )}
        </div>
      </div>

      {/* 放大时显示醒目的两段切换开关：移动图片 vs 框选截取 */}
      {zoom > 1 && (
        <div className="inline-flex p-1 rounded-xl bg-zinc-100 border border-zinc-200/80 gap-1">
          <button
            type="button"
            onClick={() => setPanMode(true)}
            className={`inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg text-xs font-medium transition ${
              panMode
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <Hand className="w-3.5 h-3.5" />
            手指移动图片
          </button>
          <button
            type="button"
            onClick={() => setPanMode(false)}
            className={`inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg text-xs font-medium transition ${
              !panMode
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <Crop className="w-3.5 h-3.5" />
            开始框选
          </button>
        </div>
      )}

      {/* 可滚动缩放视口 */}
      <div
        ref={viewportRef}
        className="w-full max-h-[65vh] overflow-auto overscroll-contain rounded-2xl border border-zinc-200 bg-zinc-950/5 [-webkit-overflow-scrolling:touch]"
      >
        <div
          ref={imageLayerRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={zoom > 1 ? { width: `${zoom * 100}%` } : undefined}
          className={`relative mx-auto select-none ${
            zoom === 1 ? 'w-fit max-w-full' : ''
          } ${
            isPanningActive
              ? 'touch-pan-x touch-pan-y cursor-grab active:cursor-grabbing'
              : 'touch-none cursor-crosshair'
          }`}
        >
          <img
            src={imageUrl}
            alt="试卷预览"
            draggable={false}
            className={`block h-auto pointer-events-none ${
              zoom === 1 ? 'max-w-full max-h-[62vh]' : 'w-full'
            }`}
          />

          {rect && rect.w > 0.01 && rect.h > 0.01 && (
            <div
              style={{
                left: `${rect.x * 100}%`,
                top: `${rect.y * 100}%`,
                width: `${rect.w * 100}%`,
                height: `${rect.h * 100}%`,
              }}
              className="absolute border-2 border-indigo-600 bg-indigo-500/15 shadow-[0_0_0_9999px_rgba(15,23,42,0.28)] pointer-events-none rounded-sm"
            >
              <span className="absolute -top-6 left-0 rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-medium text-white whitespace-nowrap">
                已框选区域
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
