import React, { useEffect, useRef, useState } from 'react';
import { Check, Eraser, Loader2, RotateCcw, Square, Undo2, X } from 'lucide-react';

interface FigureEraserModalProps {
  imageUrl: string;
  onClose: () => void;
  onSave: (blob: Blob) => Promise<void>;
}

type ToolMode = 'brush' | 'rect';

export const FigureEraserModal: React.FC<FigureEraserModalProps> = ({
  imageUrl,
  onClose,
  onSave,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const origImgRef = useRef<HTMLImageElement | null>(null);

  const [tool, setTool] = useState<ToolMode>('brush');
  const [brushSize, setBrushSize] = useState<number>(28);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState<ImageData[]>([]);

  const drawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const rectStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      origImgRef.current = img;
      const canvas = canvasRef.current;
      const overlay = overlayRef.current;
      if (!canvas || !overlay) return;
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      overlay.width = img.naturalWidth;
      overlay.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      setHistory([ctx.getImageData(0, 0, canvas.width, canvas.height)]);
      setLoaded(true);
    };
    img.src = imageUrl;
  }, [imageUrl]);

  const getCanvasPoint = (e: React.PointerEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const pushSnapshot = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
    setHistory((prev) => [...prev.slice(-19), snap]);
  };

  const handleUndo = () => {
    if (history.length <= 1) return;
    const nextHistory = history.slice(0, -1);
    const prevSnap = nextHistory[nextHistory.length - 1];
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx && prevSnap) {
      ctx.putImageData(prevSnap, 0, 0);
      setHistory(nextHistory);
    }
  };

  const handleReset = () => {
    const img = origImgRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!img || !canvas || !ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    setHistory([ctx.getImageData(0, 0, canvas.width, canvas.height)]);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!loaded || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    drawingRef.current = true;

    if (tool === 'brush') {
      lastPtRef.current = pt;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      // 按原图尺寸自适应笔刷粗细
      const scaledSize = Math.max(8, Math.round((brushSize * canvas.width) / 720));
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, scaledSize / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      rectStartRef.current = pt;
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!drawingRef.current || !e.isPrimary) return;
    const pt = getCanvasPoint(e);

    if (tool === 'brush') {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      const prev = lastPtRef.current;
      if (!canvas || !ctx || !prev) return;
      const scaledSize = Math.max(8, Math.round((brushSize * canvas.width) / 720));
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = scaledSize;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      lastPtRef.current = pt;
    } else {
      const overlay = overlayRef.current;
      const octx = overlay?.getContext('2d');
      const start = rectStartRef.current;
      if (!overlay || !octx || !start) return;
      octx.clearRect(0, 0, overlay.width, overlay.height);
      const x = Math.min(start.x, pt.x);
      const y = Math.min(start.y, pt.y);
      const w = Math.abs(pt.x - start.x);
      const h = Math.abs(pt.y - start.y);
      octx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      octx.fillRect(x, y, w, h);
      octx.strokeStyle = '#4F46E5';
      octx.lineWidth = Math.max(2, overlay.width / 350);
      octx.setLineDash([8, 6]);
      octx.strokeRect(x, y, w, h);
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;

    if (tool === 'rect') {
      const pt = getCanvasPoint(e);
      const start = rectStartRef.current;
      const canvas = canvasRef.current;
      const overlay = overlayRef.current;
      const ctx = canvas?.getContext('2d');
      const octx = overlay?.getContext('2d');
      if (octx && overlay) octx.clearRect(0, 0, overlay.width, overlay.height);
      if (start && ctx) {
        const x = Math.min(start.x, pt.x);
        const y = Math.min(start.y, pt.y);
        const w = Math.abs(pt.x - start.x);
        const h = Math.abs(pt.y - start.y);
        if (w > 4 && h > 4) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(x, y, w, h);
          pushSnapshot();
        }
      }
      rectStartRef.current = null;
    } else {
      lastPtRef.current = null;
      pushSnapshot();
    }
  };

  const handleConfirmSave = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setSaving(true);
    try {
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('导出涂抹图片失败'))),
          'image/jpeg',
          0.93
        );
      });
      await onSave(blob);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* 顶栏 */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-100">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">涂抹擦除无关文字与答案</h3>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              用白笔涂抹手写圈画，或切到「框选涂白」一键擦掉一整行多余题干/答案。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 工具栏 */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 bg-zinc-50 border-b border-zinc-100">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-0.5 rounded-lg bg-zinc-200/70 gap-0.5">
              <button
                type="button"
                onClick={() => setTool('brush')}
                className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-xs font-medium transition ${
                  tool === 'brush' ? 'bg-white text-indigo-700 shadow-sm' : 'text-zinc-600'
                }`}
              >
                <Eraser className="w-3.5 h-3.5" />
                画笔涂白
              </button>
              <button
                type="button"
                onClick={() => setTool('rect')}
                className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-xs font-medium transition ${
                  tool === 'rect' ? 'bg-white text-indigo-700 shadow-sm' : 'text-zinc-600'
                }`}
              >
                <Square className="w-3.5 h-3.5" />
                框选整块涂白
              </button>
            </div>

            {tool === 'brush' && (
              <div className="inline-flex items-center gap-1 text-xs text-zinc-500 ml-1">
                <span>粗细：</span>
                {[
                  { label: '细', size: 16 },
                  { label: '中', size: 28 },
                  { label: '粗', size: 46 },
                ].map((opt) => (
                  <button
                    key={opt.size}
                    type="button"
                    onClick={() => setBrushSize(opt.size)}
                    className={`h-7 px-2 rounded-md border text-[11px] font-medium transition ${
                      brushSize === opt.size
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                        : 'border-zinc-200 bg-white text-zinc-600'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={history.length <= 1}
              onClick={handleUndo}
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-40 text-xs text-zinc-700"
            >
              <Undo2 className="w-3.5 h-3.5" />
              撤销
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs text-zinc-700"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              还原
            </button>
          </div>
        </div>

        {/* 画布区 */}
        <div className="flex-1 overflow-auto p-4 bg-zinc-100/80 flex items-center justify-center">
          <div className="relative inline-block shadow-sm border border-zinc-300 bg-white rounded-lg overflow-hidden select-none touch-none">
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="block max-w-full max-h-[58vh] w-auto h-auto cursor-crosshair"
            />
            <canvas
              ref={overlayRef}
              className="absolute inset-0 w-full h-full pointer-events-none"
            />
          </div>
        </div>

        {/* 底栏 */}
        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-zinc-100 bg-white">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-600"
          >
            取消
          </button>
          <button
            type="button"
            disabled={!loaded || saving}
            onClick={handleConfirmSave}
            className="inline-flex items-center gap-1.5 h-9 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-medium shadow-sm"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            保存擦除结果
          </button>
        </div>
      </div>
    </div>
  );
};
