import React, { useState, useRef, useEffect, useCallback } from 'react';
import { ZoomIn, ZoomOut, Move, X, Check } from 'lucide-react';

const OUTPUT_WIDTH = 1200;
const OUTPUT_HEIGHT = 400; // Exact 3:1 aspect ratio

/**
 * Interactive 3:1 cover image cropper modal with drag-to-reposition, zoom, and live preview.
 */
export function CoverImageCropperModal({ isOpen, imageSrc, onCancel, onApply }) {
  const frameRef = useRef(null);
  const imgRef = useRef(null);
  const previewCanvasRef = useRef(null);
  const dragStateRef = useRef(null);

  const [imgSize, setImgSize] = useState({ width: 0, height: 0 });
  const [frameSize, setFrameSize] = useState({ width: 600, height: 200 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [applying, setApplying] = useState(false);

  // Measure crop frame responsively
  useEffect(() => {
    if (!isOpen) return undefined;
    const measure = () => {
      if (frameRef.current) {
        const rect = frameRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setFrameSize({ width: rect.width, height: rect.height });
        }
      }
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [isOpen]);

  // Reset zoom/offset when a new image opens
  useEffect(() => {
    if (isOpen) {
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    }
  }, [isOpen, imageSrc]);

  const baseScale =
    imgSize.width > 0 && imgSize.height > 0
      ? Math.max(frameSize.width / imgSize.width, frameSize.height / imgSize.height)
      : 1;
  const effectiveScale = baseScale * zoom;

  const clampOffset = useCallback(
    (rawX, rawY, nextScale = effectiveScale) => {
      if (!imgSize.width || !imgSize.height) return { x: 0, y: 0 };
      const dispW = imgSize.width * nextScale;
      const dispH = imgSize.height * nextScale;
      const maxX = Math.max(0, (dispW - frameSize.width) / 2);
      const maxY = Math.max(0, (dispH - frameSize.height) / 2);
      return {
        x: Math.min(maxX, Math.max(-maxX, rawX)),
        y: Math.min(maxY, Math.max(-maxY, rawY)),
      };
    },
    [imgSize.width, imgSize.height, frameSize.width, frameSize.height, effectiveScale],
  );

  // Draw live 3:1 preview onto preview canvas
  useEffect(() => {
    if (!isOpen || !imgRef.current || !previewCanvasRef.current || !imgSize.width) return;
    const canvas = previewCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cropW = frameSize.width / effectiveScale;
    const cropH = frameSize.height / effectiveScale;
    const srcX = Math.max(0, imgSize.width / 2 - cropW / 2 - offset.x / effectiveScale);
    const srcY = Math.max(0, imgSize.height / 2 - cropH / 2 - offset.y / effectiveScale);

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(
      imgRef.current,
      srcX,
      srcY,
      Math.min(cropW, imgSize.width - srcX),
      Math.min(cropH, imgSize.height - srcY),
      0,
      0,
      canvas.width,
      canvas.height,
    );
  }, [isOpen, imgSize, frameSize, effectiveScale, offset]);

  const handleZoomChange = (nextZoomVal) => {
    const clampedZoom = Math.min(3, Math.max(1, Number(nextZoomVal)));
    const nextScale = baseScale * clampedZoom;
    setZoom(clampedZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, nextScale));
  };

  const handlePointerDown = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragStateRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e) => {
    if (!dragStateRef.current) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    setOffset(clampOffset(dragStateRef.current.origX + dx, dragStateRef.current.origY + dy));
  };

  const handlePointerUp = () => {
    dragStateRef.current = null;
  };

  const handleApply = async () => {
    if (!imgRef.current || !imgSize.width || applying) return;
    setApplying(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = OUTPUT_WIDTH;
      canvas.height = OUTPUT_HEIGHT;
      const ctx = canvas.getContext('2d');

      const cropW = frameSize.width / effectiveScale;
      const cropH = frameSize.height / effectiveScale;
      const srcX = Math.max(0, imgSize.width / 2 - cropW / 2 - offset.x / effectiveScale);
      const srcY = Math.max(0, imgSize.height / 2 - cropH / 2 - offset.y / effectiveScale);

      ctx.drawImage(
        imgRef.current,
        srcX,
        srcY,
        Math.min(cropW, imgSize.width - srcX),
        Math.min(cropH, imgSize.height - srcY),
        0,
        0,
        OUTPUT_WIDTH,
        OUTPUT_HEIGHT,
      );

      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
      const croppedFile = new File([blob], 'community-cover.jpg', { type: 'image/jpeg' });
      await onApply({ file: croppedFile, dataUrl });
    } finally {
      setApplying(false);
    }
  };

  if (!isOpen || !imageSrc) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Crop community cover image"
        className="w-full max-w-2xl bg-white rounded-3xl border border-neutral-200 shadow-2xl p-5 sm:p-6 space-y-5"
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-heading font-bold text-black">Crop Cover Image (3:1)</h3>
            <p className="text-xs text-neutral-500 mt-0.5">
              Drag to reposition and use the slider to zoom.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel crop"
            className="p-2 rounded-full hover:bg-neutral-100 text-neutral-600 hover:text-black transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Interactive 3:1 Crop Area */}
        <div
          ref={frameRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{ touchAction: 'none' }}
          className="sharp-image-frame relative w-full aspect-[3/1] rounded-none overflow-hidden bg-neutral-900 border border-neutral-300 cursor-grab active:cursor-grabbing select-none"
        >
          <img
            ref={imgRef}
            src={imageSrc}
            alt="Crop source"
            crossOrigin="anonymous"
            draggable={false}
            onLoad={(e) => {
              setImgSize({
                width: e.currentTarget.naturalWidth,
                height: e.currentTarget.naturalHeight,
              });
            }}
            style={{
              width: imgSize.width ? `${imgSize.width * effectiveScale}px` : '100%',
              height: imgSize.height ? `${imgSize.height * effectiveScale}px` : 'auto',
              left: '50%',
              top: '50%',
              transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
            }}
            className="absolute max-w-none pointer-events-none"
          />

          {/* Subtle Rule-of-Thirds Grid Overlay */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none border-2 border-white/70 rounded-none grid grid-cols-3 grid-rows-3"
          >
            <div className="border-r border-b border-white/25" />
            <div className="border-r border-b border-white/25" />
            <div className="border-b border-white/25" />
            <div className="border-r border-b border-white/25" />
            <div className="border-r border-b border-white/25" />
            <div className="border-b border-white/25" />
            <div className="border-r border-white/25" />
            <div className="border-r border-white/25" />
            <div />
          </div>

          <span className="absolute bottom-2.5 left-3 px-2.5 py-1 rounded-full bg-black/65 text-white text-[10px] font-semibold inline-flex items-center gap-1 pointer-events-none">
            <Move className="w-3 h-3" />
            <span>Drag to reposition</span>
          </span>
        </div>

        {/* Zoom Controls & Live Preview */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
          <div className="flex items-center gap-2.5 flex-1">
            <button
              type="button"
              onClick={() => handleZoomChange(zoom - 0.15)}
              aria-label="Zoom out"
              className="p-2 rounded-full border border-neutral-200 hover:border-black text-neutral-700"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <input
              type="range"
              min="1"
              max="3"
              step="0.05"
              value={zoom}
              onChange={(e) => handleZoomChange(e.target.value)}
              aria-label="Zoom level"
              className="flex-1 accent-black cursor-pointer"
            />
            <button
              type="button"
              onClick={() => handleZoomChange(zoom + 0.15)}
              aria-label="Zoom in"
              className="p-2 rounded-full border border-neutral-200 hover:border-black text-neutral-700"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <span className="text-xs font-bold text-neutral-600 w-10 text-right">
              {zoom.toFixed(1)}x
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              Live Preview
            </span>
            <canvas
              ref={previewCanvasRef}
              width={240}
              height={80}
              className="sharp-image-frame w-36 h-12 rounded-none border border-neutral-200 bg-neutral-100 object-cover"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-neutral-100">
          <button
            type="button"
            onClick={onCancel}
            disabled={applying}
            className="px-5 py-2.5 rounded-full border border-neutral-300 hover:border-black text-xs font-bold text-black transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            disabled={applying || !imgSize.width}
            className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-black hover:bg-neutral-800 text-white text-xs font-bold transition disabled:opacity-50"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{applying ? 'Applying...' : 'Apply Crop'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default CoverImageCropperModal;
