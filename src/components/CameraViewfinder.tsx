import React, { useEffect, useState } from 'react';
import {
  AspectRatioId,
  FilterPreset,
  GridMode,
  ProSettings,
  StudioSceneId,
} from '../types/camera';
import {
  HistogramData,
  buildCssFilterString,
  getWarmthOverlayStyle,
} from '../utils/imageProcessing';
import { HistogramHUD } from './HistogramHUD';

export const STUDIO_SCENES: Record<
  StudioSceneId,
  { label: string; src: string }
> = {
  daylight: {
    label: 'Coastal Pavilion',
    src: '/src/assets/images/viewfinder_daylight_scene_1796013084119.jpg',
  },
  stilllife: {
    label: 'Rangefinder Desk',
    src: '/src/assets/images/viewfinder_studio_stilllife_1796013084005.jpg',
  },
};

interface CameraViewfinderProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  studioImgRef: React.RefObject<HTMLImageElement | null>;
  sourceMode: 'camera' | 'studio';
  studioScene: StudioSceneId;
  onChangeStudioScene: (scene: StudioSceneId) => void;
  onRequestCamera: () => void;
  cameraError: string | null;
  aspectRatio: AspectRatioId;
  zoom: number;
  mirrored: boolean;
  preset: FilterPreset;
  filterIntensity: number;
  proSettings: ProSettings;
  gridMode: GridMode;
  showLevel: boolean;
  showHistogram: boolean;
  histogramData: HistogramData;
  countdown: number | null;
  isFlashing: boolean;
  isRecording: boolean;
  recordingSeconds: number;
  burstProgress: number | null;
  focusPoint: { x: number; y: number; key: number } | null;
  onTapFocus: (xPct: number, yPct: number) => void;
  onAdjustExposure: (ev: number) => void;
}

export const CameraViewfinder: React.FC<CameraViewfinderProps> = ({
  videoRef,
  studioImgRef,
  sourceMode,
  studioScene,
  onChangeStudioScene,
  onRequestCamera,
  cameraError,
  aspectRatio,
  zoom,
  mirrored,
  preset,
  filterIntensity,
  proSettings,
  gridMode,
  showLevel,
  showHistogram,
  histogramData,
  countdown,
  isFlashing,
  isRecording,
  recordingSeconds,
  burstProgress,
  focusPoint,
  onTapFocus,
  onAdjustExposure,
}) => {
  const [tiltDeg, setTiltDeg] = useState(0);

  useEffect(() => {
    if (!showLevel || typeof window === 'undefined') return;
    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (typeof e.gamma === 'number') {
        setTiltDeg(Math.max(-15, Math.min(15, e.gamma * 0.5)));
      }
    };
    window.addEventListener('deviceorientation', handleOrientation);
    return () => window.removeEventListener('deviceorientation', handleOrientation);
  }, [showLevel]);

  const cssFilter = buildCssFilterString(preset, proSettings, filterIntensity);
  const warmthOverlay = getWarmthOverlayStyle(proSettings.warmth);
  const intensityT = Math.max(0, Math.min(1, filterIntensity / 100));

  const aspectClassMap: Record<AspectRatioId, string> = {
    '16:9': 'aspect-video w-full max-w-[1040px]',
    '4:3': 'aspect-[4/3] w-full max-w-[820px]',
    '1:1': 'aspect-square h-full max-h-[580px] max-w-[580px]',
    '9:16': 'aspect-[9/16] h-full max-h-[600px]',
  };

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = Math.max(8, Math.min(92, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(8, Math.min(92, ((e.clientY - rect.top) / rect.height) * 100));
    onTapFocus(xPct, yPct);
  };

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const mediaTransform = `${mirrored ? 'scaleX(-1) ' : ''}scale(${
    zoom < 1 ? 0.72 + zoom * 0.28 : zoom
  })`;

  return (
    <div className="relative flex-1 flex items-center justify-center bg-[#050507] p-2 sm:p-4 overflow-hidden select-none min-h-[340px]">
      {/* Framed optical viewport matching active aspect ratio */}
      <div
        onClick={handleStageClick}
        className={`relative overflow-hidden bg-black rounded-xl border border-white/10 shadow-2xl cursor-crosshair transition-[aspect-ratio,max-width] duration-200 ${aspectClassMap[aspectRatio]}`}
      >
        {/* Live Camera Video Element */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 w-full h-full object-cover transition-transform duration-150 ease-out ${
            sourceMode === 'camera' ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
          style={{
            filter: cssFilter,
            transform: mediaTransform,
          }}
        />

        {/* Studio Test Scene Image Element (when camera not active) */}
        <img
          ref={studioImgRef}
          src={STUDIO_SCENES[studioScene].src}
          alt={STUDIO_SCENES[studioScene].label}
          referrerPolicy="no-referrer"
          className={`absolute inset-0 w-full h-full object-cover transition-transform duration-150 ease-out ${
            sourceMode === 'studio' ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
          style={{
            filter: cssFilter,
            transform: mediaTransform,
          }}
        />

        {/* Preset Color Grading Overlay */}
        {preset.tintColor && preset.tintOpacity ? (
          <div
            className="absolute inset-0 pointer-events-none mix-blend-soft-light"
            style={{
              backgroundColor: preset.tintColor,
              opacity: preset.tintOpacity * intensityT,
            }}
          />
        ) : null}

        {/* Warmth Kelvin Overlay */}
        {warmthOverlay.opacity > 0.005 ? (
          <div
            className="absolute inset-0 pointer-events-none mix-blend-soft-light"
            style={{
              backgroundColor: warmthOverlay.color,
              opacity: warmthOverlay.opacity,
            }}
          />
        ) : null}

        {/* Optical Vignette Overlay */}
        {proSettings.vignette > 1 ? (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background: `radial-gradient(circle, rgba(0,0,0,0) 42%, rgba(0,0,0,${(
                (proSettings.vignette / 100) *
                0.65
              ).toFixed(3)}) 100%)`,
            }}
          />
        ) : null}

        {/* Composition Grids */}
        {gridMode === 'thirds' && (
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/25" />
            <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/25" />
            <div className="absolute top-1/3 left-0 right-0 h-px bg-white/25" />
            <div className="absolute top-2/3 left-0 right-0 h-px bg-white/25" />
          </div>
        )}
        {gridMode === 'golden' && (
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute left-[38.2%] top-0 bottom-0 w-px bg-amber-400/25" />
            <div className="absolute left-[61.8%] top-0 bottom-0 w-px bg-amber-400/25" />
            <div className="absolute top-[38.2%] left-0 right-0 h-px bg-amber-400/25" />
            <div className="absolute top-[61.8%] left-0 right-0 h-px bg-amber-400/25" />
          </div>
        )}
        {gridMode === 'crosshair' && (
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div className="w-8 h-px bg-white/50" />
            <div className="absolute h-8 w-px bg-white/50" />
            <div className="absolute w-24 h-24 rounded-full border border-white/15" />
          </div>
        )}

        {/* Horizon Level Gauge */}
        {showLevel && (
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div className="relative flex items-center justify-center w-36">
              <div className="w-6 h-px bg-white/40" />
              <div
                className={`mx-2 w-16 h-0.5 transition-transform duration-100 ${
                  Math.abs(tiltDeg) < 1.2 ? 'bg-amber-400' : 'bg-white/75'
                }`}
                style={{ transform: `rotate(${tiltDeg}deg)` }}
              />
              <div className="w-6 h-px bg-white/40" />
            </div>
          </div>
        )}

        {/* Tap-to-Focus Reticle */}
        {focusPoint && (
          <div
            key={focusPoint.key}
            className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none z-20"
            style={{ left: `${focusPoint.x}%`, top: `${focusPoint.y}%` }}
          >
            <div className="w-16 h-16 border border-amber-400 rounded-md flex items-center justify-center shadow-[0_0_0_1px_rgba(0,0,0,0.5)] animate-[ping_0.35s_ease-out_1]">
              <div className="w-1.5 h-1.5 rounded-full bg-amber-400" />
            </div>
            <div className="absolute inset-0 w-16 h-16 border border-amber-400/90 rounded-md flex items-center justify-center">
              <div className="w-1 h-1 rounded-full bg-amber-400" />
            </div>
            <div className="mt-1 text-center text-[10px] font-mono-tabular text-amber-300 drop-shadow">
              AF · AE
            </div>
          </div>
        )}

        {/* Top-Left Optical Info Overlay (clean unboxed text with subtle scrim) */}
        <div className="absolute top-3 left-3 right-3 flex items-start justify-between pointer-events-none z-10">
          <div className="bg-black/55 backdrop-blur-sm px-2.5 py-1 rounded-md border border-white/10 text-[11px] font-mono-tabular text-zinc-200 flex items-center gap-2">
            <span className="text-amber-400 font-semibold">{preset.name}</span>
            <span className="text-zinc-500">/</span>
            <span>{zoom.toFixed(1)}×</span>
            <span className="text-zinc-500">/</span>
            <span>EV {proSettings.exposureEV >= 0 ? `+${proSettings.exposureEV.toFixed(1)}` : proSettings.exposureEV.toFixed(1)}</span>
          </div>

          <div className="flex items-center gap-2 pointer-events-auto">
            {isRecording && (
              <div className="bg-red-600/90 text-white px-2.5 py-1 rounded-md text-xs font-mono-tabular flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                <span>REC {formatDuration(recordingSeconds)}</span>
              </div>
            )}

            {sourceMode === 'studio' && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-center gap-1 bg-black/70 backdrop-blur-md border border-white/15 rounded-lg p-1"
              >
                <button
                  type="button"
                  onClick={() => onChangeStudioScene(studioScene === 'daylight' ? 'stilllife' : 'daylight')}
                  className="px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:text-white rounded hover:bg-white/10 transition-colors whitespace-nowrap"
                  title="Switch studio test scene"
                >
                  Scene: {STUDIO_SCENES[studioScene].label}
                </button>
                <button
                  type="button"
                  onClick={onRequestCamera}
                  className="px-2.5 py-1 text-[11px] font-medium bg-amber-500 text-zinc-950 rounded hover:bg-amber-400 transition-colors whitespace-nowrap"
                >
                  Enable Live Cam
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Camera Permission / Fallback Notice (non-intrusive bottom-left in studio mode if error) */}
        {sourceMode === 'studio' && cameraError && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-3 left-3 z-10 bg-black/70 backdrop-blur-md border border-white/10 rounded-lg px-3 py-1.5 text-[11px] text-zinc-300 max-w-xs"
          >
            Studio Preview active ({cameraError})
          </div>
        )}

        {/* Live RGB Histogram HUD */}
        {showHistogram && (
          <div className="absolute bottom-3 right-3 z-10">
            <HistogramHUD data={histogramData} />
          </div>
        )}

        {/* Quick Vertical EV Slider on Right Edge of Viewfinder */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-10 flex-col items-center gap-1.5 bg-black/55 backdrop-blur-md border border-white/10 rounded-lg py-2.5 px-1.5"
          title="Quick Exposure Compensation (EV)"
        >
          <span className="text-[10px] font-mono-tabular text-zinc-400">+2</span>
          <input
            type="range"
            min={-2}
            max={2}
            step={0.1}
            value={proSettings.exposureEV}
            onChange={(e) => onAdjustExposure(parseFloat(e.target.value))}
            aria-label="Exposure EV"
            className="h-24 w-1.5 accent-amber-500 cursor-pointer [writing-mode:vertical-lr] [direction:rtl]"
          />
          <span className="text-[10px] font-mono-tabular text-zinc-400">-2</span>
        </div>

        {/* Burst Progress Indicator */}
        {burstProgress !== null && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 bg-black/80 border border-amber-500/40 px-4 py-1.5 rounded-lg text-xs font-mono-tabular text-amber-300">
            4K Burst Shot {burstProgress} / 5
          </div>
        )}

        {/* Timer Countdown Overlay */}
        {countdown !== null && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/35 backdrop-blur-[1px] pointer-events-none">
            <span className="font-display text-7xl sm:text-8xl font-bold text-white drop-shadow-2xl font-mono-tabular">
              {countdown}
            </span>
          </div>
        )}

        {/* Shutter Flash Pulse */}
        {isFlashing && (
          <div className="absolute inset-0 z-40 bg-white pointer-events-none transition-opacity duration-150" />
        )}
      </div>
    </div>
  );
};
