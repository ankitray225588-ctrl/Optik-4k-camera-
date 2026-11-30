import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
  Film,
  Image as ImageIcon,
} from 'lucide-react';
import { CapturedMedia } from '../types/camera';
import { formatBytes } from '../utils/imageProcessing';

interface GalleryModalProps {
  isOpen: boolean;
  items: CapturedMedia[];
  initialSelectedId: string | null;
  onClose: () => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

export const GalleryModal: React.FC<GalleryModalProps> = ({
  isOpen,
  items,
  initialSelectedId,
  onClose,
  onDelete,
  onClearAll,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId);
  const [zoomInspect, setZoomInspect] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedId(initialSelectedId ?? items[0]?.id ?? null);
      setZoomInspect(false);
    }
  }, [isOpen, initialSelectedId, items]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeItem = items.find((item) => item.id === selectedId) ?? items[0] ?? null;

  const handleDownload = (item: CapturedMedia) => {
    const a = document.createElement('a');
    a.href = item.dataUrl;
    const ext = item.type === 'video' ? 'webm' : 'jpg';
    const ts = new Date(item.timestamp).toISOString().replace(/[:.]/g, '-').slice(0, 19);
    a.download = `optik-${item.resolutionId}-${item.filterId}-${ts}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleCopy = async (item: CapturedMedia) => {
    if (item.type !== 'photo') return;
    try {
      const res = await fetch(item.dataUrl);
      const blob = await res.blob();
      // Convert JPEG to PNG blob for broad Clipboard API compatibility
      const img = new Image();
      img.src = URL.createObjectURL(blob);
      await new Promise<void>((resolve) => {
        img.onload = () => resolve();
      });
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d');
      ctx?.drawImage(img, 0, 0);
      const pngBlob = await new Promise<Blob | null>((resolve) =>
        c.toBlob((b) => resolve(b), 'image/png')
      );
      URL.revokeObjectURL(img.src);
      if (pngBlob && navigator.clipboard && 'write' in navigator.clipboard) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
        setCopiedId(item.id);
        setTimeout(() => setCopiedId(null), 1800);
      }
    } catch {
      // Fallback silent ignore if browser restricts clipboard image write
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Captured 4K Photo and Video Gallery"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between px-4 sm:px-6 h-16 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3">
          <h2 className="font-display text-lg font-semibold text-white whitespace-nowrap">
            Capture Roll
          </h2>
          <span className="text-xs font-mono-tabular text-zinc-400">
            {items.length} {items.length === 1 ? 'item' : 'items'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {items.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="min-h-[44px] px-3 text-xs font-medium text-zinc-400 hover:text-red-400 transition-colors whitespace-nowrap"
            >
              Clear All
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/15 text-white transition-colors"
            aria-label="Close gallery"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Content */}
      {items.length === 0 || !activeItem ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
          <div className="w-16 h-16 rounded-2xl bg-zinc-900 border border-white/10 flex items-center justify-center mb-4">
            <ImageIcon className="w-7 h-7 text-zinc-500" />
          </div>
          <p className="font-display text-lg font-medium text-zinc-200">No 4K captures yet</p>
          <p className="text-sm text-zinc-400 mt-1 max-w-sm">
            Click the shutter button in the viewfinder to snap a 4K photo with your active filter.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-6 min-h-[44px] px-5 py-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm rounded-lg transition-colors"
          >
            Return to Camera
          </button>
        </div>
      ) : (
        <div className="flex-1 flex flex-col lg:flex-row min-h-0">
          {/* Active Media Stage */}
          <div className="flex-1 flex flex-col min-h-0 bg-[#050507]">
            <div className="flex-1 relative flex items-center justify-center p-4 overflow-auto">
              {activeItem.type === 'video' ? (
                <video
                  src={activeItem.dataUrl}
                  controls
                  autoPlay
                  loop
                  className="max-h-full max-w-full rounded-lg border border-white/10 shadow-2xl"
                />
              ) : (
                <img
                  src={activeItem.dataUrl}
                  alt={`Captured ${activeItem.resolutionLabel} photo`}
                  referrerPolicy="no-referrer"
                  onClick={() => setZoomInspect((z) => !z)}
                  className={`rounded-lg border border-white/10 shadow-2xl transition-transform duration-200 ${
                    zoomInspect
                      ? 'max-w-none max-h-none cursor-zoom-out scale-100'
                      : 'max-h-full max-w-full object-contain cursor-zoom-in'
                  }`}
                />
              )}
            </div>

            {/* Active Metadata & Actions Bar */}
            <div className="border-t border-white/10 bg-[#0C0C0F] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tabular text-zinc-200">
                  <span className="text-amber-400 font-semibold">{activeItem.resolutionLabel}</span>
                  <span className="text-zinc-600">·</span>
                  <span>
                    {activeItem.width} × {activeItem.height}
                  </span>
                  <span className="text-zinc-600">·</span>
                  <span>{activeItem.filterName}</span>
                  <span className="text-zinc-600">·</span>
                  <span>{formatBytes(activeItem.fileSizeBytes)}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-tabular text-zinc-400">
                  <span>ISO {activeItem.exif.iso}</span>
                  <span className="text-zinc-700">/</span>
                  <span>{activeItem.exif.shutter}</span>
                  <span className="text-zinc-700">/</span>
                  <span>{activeItem.exif.aperture}</span>
                  <span className="text-zinc-700">/</span>
                  <span>{activeItem.exif.focalLength}</span>
                  <span className="text-zinc-700">/</span>
                  <span>{new Date(activeItem.timestamp).toLocaleString()}</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {activeItem.type === 'photo' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setZoomInspect((z) => !z)}
                      className="min-h-[44px] px-3.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-medium text-zinc-200 flex items-center gap-2 transition-colors whitespace-nowrap"
                    >
                      {zoomInspect ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
                      <span>{zoomInspect ? 'Fit View' : '1:1 4K Inspect'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(activeItem)}
                      className="min-h-[44px] px-3.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-medium text-zinc-200 flex items-center gap-2 transition-colors whitespace-nowrap"
                    >
                      {copiedId === activeItem.id ? (
                        <>
                          <Check className="w-4 h-4 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => handleDownload(activeItem)}
                  className="min-h-[44px] px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>Download {activeItem.type === 'video' ? 'Video' : '4K Photo'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(activeItem.id)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-white/10 bg-white/5 hover:bg-red-500/20 hover:border-red-500/40 text-zinc-400 hover:text-red-300 transition-colors"
                  aria-label="Delete item"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Contact Sheet Sidebar / Bottom Strip */}
          <aside className="lg:w-72 border-t lg:border-t-0 lg:border-l border-white/10 bg-[#0A0A0D] p-3 overflow-x-auto lg:overflow-y-auto shrink-0">
            <div className="flex lg:grid lg:grid-cols-2 gap-2.5">
              {items.map((item) => {
                const selected = item.id === activeItem.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(item.id);
                      setZoomInspect(false);
                    }}
                    className={`group relative shrink-0 w-24 lg:w-full aspect-[4/3] rounded-lg overflow-hidden border transition-all text-left ${
                      selected
                        ? 'border-amber-500 ring-2 ring-amber-500/30'
                        : 'border-white/10 hover:border-white/30'
                    }`}
                  >
                    <img
                      src={item.thumbnailUrl}
                      alt={item.filterName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent p-1.5 flex items-center justify-between">
                      <span className="text-[10px] font-mono-tabular text-white truncate">
                        {item.resolutionId.toUpperCase()}
                      </span>
                      {item.type === 'video' && <Film className="w-3 h-3 text-amber-400 shrink-0" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
