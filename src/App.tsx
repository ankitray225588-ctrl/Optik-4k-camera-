import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  FlipHorizontal,
  Grid3X3,
  Images,
  RefreshCw,
  SlidersHorizontal,
  Timer,
  Volume2,
  VolumeX,
  Zap,
  ZapOff,
  BarChart2,
  Compass,
  Video,
  Layers,
  Aperture,
} from 'lucide-react';
import {
  ASPECT_RATIOS,
  AspectRatioId,
  CaptureMode,
  CapturedMedia,
  DEFAULT_PRO_SETTINGS,
  FILTER_PRESETS,
  FilterId,
  FlashMode,
  GridMode,
  ProSettings,
  RESOLUTION_OPTIONS,
  ResolutionId,
  StudioSceneId,
  TimerSeconds,
  getTargetDimensions,
} from './types/camera';
import {
  HistogramData,
  buildCssFilterString,
  capture4KPhoto,
  computeHistogram,
  drawFilteredFrameToCanvas,
} from './utils/imageProcessing';
import {
  playFocusConfirmSound,
  playShutterSound,
  playTimerBeep,
} from './utils/sound';
import {
  clearAllMedia,
  deleteMediaItem,
  loadGalleryMedia,
  saveMediaItem,
} from './utils/storage';
import { CameraViewfinder, STUDIO_SCENES } from './components/CameraViewfinder';
import { FilterStrip } from './components/FilterStrip';
import { ProControlsPanel } from './components/ProControlsPanel';
import { GalleryModal } from './components/GalleryModal';

const ZOOM_PRESETS = [0.5, 1, 2, 3, 5];

export default function App() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const studioImgRef = useRef<HTMLImageElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordRafRef = useRef<number | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);

  // Source & hardware state
  const [sourceMode, setSourceMode] = useState<'camera' | 'studio'>('studio');
  const [studioScene, setStudioScene] = useState<StudioSceneId>('daylight');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [mirrored, setMirrored] = useState<boolean>(false);

  // Core 4K camera settings
  const [captureMode, setCaptureMode] = useState<CaptureMode>('photo');
  const [resolutionId, setResolutionId] = useState<ResolutionId>('4k');
  const [aspectRatio, setAspectRatio] = useState<AspectRatioId>('16:9');
  const [filterId, setFilterId] = useState<FilterId>('4k-ultra');
  const [filterIntensity, setFilterIntensity] = useState<number>(100);
  const [proSettings, setProSettings] = useState<ProSettings>({ ...DEFAULT_PRO_SETTINGS });
  const [showProDrawer, setShowProDrawer] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(1);

  // Viewfinder utilities
  const [flashMode, setFlashMode] = useState<FlashMode>('off');
  const [timerSeconds, setTimerSeconds] = useState<TimerSeconds>(0);
  const [gridMode, setGridMode] = useState<GridMode>('thirds');
  const [showLevel, setShowLevel] = useState<boolean>(false);
  const [showHistogram, setShowHistogram] = useState<boolean>(true);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  // Transient UI states
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isFlashing, setIsFlashing] = useState<boolean>(false);
  const [isCapturing, setIsCapturing] = useState<boolean>(false);
  const [burstProgress, setBurstProgress] = useState<number | null>(null);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [focusPoint, setFocusPoint] = useState<{ x: number; y: number; key: number } | null>(null);
  const [lastNotice, setLastNotice] = useState<string | null>(null);

  // Gallery state
  const [galleryItems, setGalleryItems] = useState<CapturedMedia[]>([]);
  const [galleryOpen, setGalleryOpen] = useState<boolean>(false);
  const [galleryInitialId, setGalleryInitialId] = useState<string | null>(null);

  // Live histogram state
  const [histogramData, setHistogramData] = useState<HistogramData>({
    r: [],
    g: [],
    b: [],
    l: [],
  });

  const activePreset = useMemo(
    () => FILTER_PRESETS.find((p) => p.id === filterId) ?? FILTER_PRESETS[0],
    [filterId]
  );

  const targetDims = useMemo(
    () => getTargetDimensions(resolutionId, aspectRatio),
    [resolutionId, aspectRatio]
  );

  const activeResOption = useMemo(
    () => RESOLUTION_OPTIONS.find((r) => r.id === resolutionId) ?? RESOLUTION_OPTIONS[0],
    [resolutionId]
  );

  // Load persisted 4K gallery on mount
  useEffect(() => {
    loadGalleryMedia().then((items) => setGalleryItems(items));
  }, []);

  const showToast = useCallback((msg: string) => {
    setLastNotice(msg);
    window.setTimeout(() => {
      setLastNotice((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  // Stop existing stream cleanly
  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  // Start physical webcam stream (requesting 4K 3840x2160 ideal)
  const startCameraStream = useCallback(
    async (explicitDeviceId?: string, nextFacing?: 'environment' | 'user') => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Camera API unavailable');
        setSourceMode('studio');
        return;
      }

      stopCameraStream();
      setCameraError(null);

      const useFacing = nextFacing ?? facingMode;
      const videoConstraints: MediaTrackConstraints = explicitDeviceId
        ? {
            deviceId: { exact: explicitDeviceId },
            width: { ideal: 3840 },
            height: { ideal: 2160 },
          }
        : {
            facingMode: { ideal: useFacing },
            width: { ideal: 3840 },
            height: { ideal: 2160 },
          };

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false,
        });
        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        setSourceMode('camera');
        setMirrored(useFacing === 'user');

        // Enumerate devices once permitted
        const allDevices = await navigator.mediaDevices.enumerateDevices();
        const videoInputs = allDevices.filter((d) => d.kind === 'videoinput');
        setDevices(videoInputs);
        const activeTrack = stream.getVideoTracks()[0];
        const trackSettings = activeTrack?.getSettings();
        if (trackSettings?.deviceId) {
          setSelectedDeviceId(trackSettings.deviceId);
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.name === 'NotAllowedError'
              ? 'Permission denied'
              : err.name === 'NotFoundError'
              ? 'No camera detected'
              : 'Camera unavailable'
            : 'Camera unavailable';
        setCameraError(msg);
        setSourceMode('studio');
      }
    },
    [facingMode, stopCameraStream]
  );

  // Attempt initial camera startup softly on mount
  useEffect(() => {
    startCameraStream();
    return () => {
      stopCameraStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Compute live RGB/Luminance Histogram periodically
  useEffect(() => {
    if (!showHistogram) return;

    const updateHist = () => {
      const cssFilter = buildCssFilterString(activePreset, proSettings, filterIntensity);
      if (sourceMode === 'camera' && videoRef.current && videoRef.current.videoWidth > 0) {
        setHistogramData(
          computeHistogram(
            videoRef.current,
            videoRef.current.videoWidth,
            videoRef.current.videoHeight,
            cssFilter
          )
        );
      } else if (
        sourceMode === 'studio' &&
        studioImgRef.current &&
        studioImgRef.current.naturalWidth > 0
      ) {
        setHistogramData(
          computeHistogram(
            studioImgRef.current,
            studioImgRef.current.naturalWidth,
            studioImgRef.current.naturalHeight,
            cssFilter
          )
        );
      }
    };

    updateHist();
    const interval = window.setInterval(updateHist, sourceMode === 'camera' ? 220 : 600);
    return () => window.clearInterval(interval);
  }, [showHistogram, sourceMode, activePreset, proSettings, filterIntensity, studioScene]);

  // Helper to resolve active optical source element + natural dimensions
  const getActiveSource = useCallback((): {
    el: HTMLVideoElement | HTMLImageElement;
    width: number;
    height: number;
  } | null => {
    if (
      sourceMode === 'camera' &&
      videoRef.current &&
      videoRef.current.videoWidth > 0 &&
      videoRef.current.videoHeight > 0
    ) {
      return {
        el: videoRef.current,
        width: videoRef.current.videoWidth,
        height: videoRef.current.videoHeight,
      };
    }
    if (
      studioImgRef.current &&
      studioImgRef.current.naturalWidth > 0 &&
      studioImgRef.current.naturalHeight > 0
    ) {
      return {
        el: studioImgRef.current,
        width: studioImgRef.current.naturalWidth,
        height: studioImgRef.current.naturalHeight,
      };
    }
    return null;
  }, [sourceMode]);

  // Toggle hardware torch if supported during flash capture
  const triggerHardwareTorch = useCallback(async (on: boolean) => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      const caps = track.getCapabilities?.() as MediaTrackCapabilities & { torch?: boolean };
      if (caps?.torch) {
        await track.applyConstraints({
          advanced: [{ torch: on } as MediaTrackConstraintSet],
        });
      }
    } catch {
      // Hardware torch unsupported on this device
    }
  }, []);

  // Capture a single 4K photo with active filter & pro adjustments
  const executeSingleCapture = useCallback(async () => {
    const sourceInfo = getActiveSource();
    if (!sourceInfo) return;

    const useFlash = flashMode === 'on' || (flashMode === 'auto' && proSettings.exposureEV < -0.3);
    if (useFlash) {
      await triggerHardwareTorch(true);
    }

    setIsFlashing(true);
    playShutterSound(soundEnabled);
    window.setTimeout(() => setIsFlashing(false), 140);

    try {
      const result = await capture4KPhoto({
        source: sourceInfo.el,
        sourceWidth: sourceInfo.width,
        sourceHeight: sourceInfo.height,
        resolutionId,
        aspectRatio,
        zoom,
        mirrored,
        preset: activePreset,
        filterIntensity,
        proSettings,
        focusPoint,
      });

      const focalMm = Math.round(24 * zoom);
      const mediaItem: CapturedMedia = {
        id: `cap-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type: 'photo',
        dataUrl: result.dataUrl,
        thumbnailUrl: result.thumbnailUrl,
        width: result.width,
        height: result.height,
        resolutionId,
        resolutionLabel: activeResOption.label,
        filterId: activePreset.id,
        filterName: activePreset.name,
        aspectRatio,
        timestamp: Date.now(),
        fileSizeBytes: result.fileSizeBytes,
        exif: {
          iso: Math.max(50, Math.round(100 * Math.pow(2, -proSettings.exposureEV * 0.5))),
          shutter: '1/250s',
          aperture: 'f/1.8',
          focalLength: `${focalMm}mm`,
          mode: captureMode === 'pro' ? 'Pro Manual' : captureMode === 'burst' ? '4K Burst' : '4K Auto',
          zoom: `${zoom.toFixed(1)}×`,
        },
      };

      await saveMediaItem(mediaItem);
      setGalleryItems((prev) => [mediaItem, ...prev]);
      showToast(
        `Clicked ${activeResOption.label} (${result.width} × ${result.height}) · ${activePreset.name}`
      );
    } finally {
      if (useFlash) {
        window.setTimeout(() => triggerHardwareTorch(false), 220);
      }
    }
  }, [
    getActiveSource,
    flashMode,
    proSettings,
    soundEnabled,
    resolutionId,
    aspectRatio,
    zoom,
    mirrored,
    activePreset,
    filterIntensity,
    focusPoint,
    activeResOption.label,
    captureMode,
    triggerHardwareTorch,
    showToast,
  ]);

  // Burst 5-shot 4K sequence
  const executeBurstCapture = useCallback(async () => {
    setIsCapturing(true);
    for (let i = 1; i <= 5; i++) {
      setBurstProgress(i);
      await executeSingleCapture();
      if (i < 5) {
        await new Promise((r) => setTimeout(r, 220));
      }
    }
    setBurstProgress(null);
    setIsCapturing(false);
    showToast(`Saved 5-shot ${activeResOption.label} burst · ${activePreset.name}`);
  }, [executeSingleCapture, activeResOption.label, activePreset.name, showToast]);

  // Start / Stop filtered video recording
  const toggleVideoRecording = useCallback(() => {
    if (isRecording) {
      if (recordRafRef.current) cancelAnimationFrame(recordRafRef.current);
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }

    const sourceInfo = getActiveSource();
    if (!sourceInfo) return;

    // Record at crisp 1920x1080 (or ratio equivalent) for smooth real-time 30fps MediaRecorder encoding
    const recDims = getTargetDimensions(resolutionId === '4k' ? '1080p' : resolutionId, aspectRatio);
    const recCanvas = document.createElement('canvas');
    recCanvas.width = recDims.width;
    recCanvas.height = recDims.height;

    const renderFrame = () => {
      const latestSource = getActiveSource();
      if (latestSource) {
        drawFilteredFrameToCanvas(
          recCanvas,
          {
            source: latestSource.el,
            sourceWidth: latestSource.width,
            sourceHeight: latestSource.height,
            resolutionId,
            aspectRatio,
            zoom,
            mirrored,
            preset: activePreset,
            filterIntensity,
            proSettings,
          },
          false
        );
      }
      recordRafRef.current = requestAnimationFrame(renderFrame);
    };
    renderFrame();

    const stream = recCanvas.captureStream(30);
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 8_000_000,
    });
    recordChunksRef.current = [];
    const startTs = Date.now();

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) recordChunksRef.current.push(e.data);
    };

    recorder.onstop = async () => {
      const blob = new Blob(recordChunksRef.current, { type: mimeType });
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(blob);
      });

      const thumbCanvas = document.createElement('canvas');
      thumbCanvas.width = 480;
      thumbCanvas.height = Math.round((480 * recDims.height) / recDims.width);
      const tCtx = thumbCanvas.getContext('2d');
      tCtx?.drawImage(recCanvas, 0, 0, thumbCanvas.width, thumbCanvas.height);

      const dur = Math.max(1, Math.round((Date.now() - startTs) / 1000));
      const item: CapturedMedia = {
        id: `vid-${Date.now()}`,
        type: 'video',
        dataUrl,
        thumbnailUrl: thumbCanvas.toDataURL('image/jpeg', 0.8),
        width: recDims.width,
        height: recDims.height,
        resolutionId,
        resolutionLabel: `${activeResOption.shortLabel} Video`,
        filterId: activePreset.id,
        filterName: activePreset.name,
        aspectRatio,
        timestamp: Date.now(),
        fileSizeBytes: blob.size,
        durationSec: dur,
        exif: {
          iso: 160,
          shutter: '1/60s',
          aperture: 'f/1.8',
          focalLength: `${Math.round(24 * zoom)}mm`,
          mode: 'Video 30fps',
          zoom: `${zoom.toFixed(1)}×`,
        },
      };

      await saveMediaItem(item);
      setGalleryItems((prev) => [item, ...prev]);
      showToast(`Saved ${dur}s filtered video · ${activePreset.name}`);
    };

    mediaRecorderRef.current = recorder;
    recorder.start(250);
    setRecordingSeconds(0);
    setIsRecording(true);
    playTimerBeep(soundEnabled, true);
  }, [
    isRecording,
    getActiveSource,
    resolutionId,
    aspectRatio,
    zoom,
    mirrored,
    activePreset,
    filterIntensity,
    proSettings,
    activeResOption.shortLabel,
    soundEnabled,
    showToast,
  ]);

  // Recording duration clock
  useEffect(() => {
    if (!isRecording) return;
    const id = window.setInterval(() => setRecordingSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [isRecording]);

  // Unified shutter trigger (respects timer, mode)
  const handleShutterClick = useCallback(async () => {
    if (isCapturing || countdown !== null) return;

    if (captureMode === 'video') {
      toggleVideoRecording();
      return;
    }

    const runAction = async () => {
      if (captureMode === 'burst') {
        await executeBurstCapture();
      } else {
        setIsCapturing(true);
        await executeSingleCapture();
        setIsCapturing(false);
      }
    };

    if (timerSeconds === 0) {
      await runAction();
      return;
    }

    // Countdown flow
    let remaining: number = timerSeconds;
    setCountdown(remaining);
    playTimerBeep(soundEnabled, false);

    const interval = window.setInterval(async () => {
      remaining -= 1;
      if (remaining > 0) {
        setCountdown(remaining);
        playTimerBeep(soundEnabled, false);
      } else {
        window.clearInterval(interval);
        setCountdown(null);
        await runAction();
      }
    }, 1000);
  }, [
    isCapturing,
    countdown,
    captureMode,
    timerSeconds,
    soundEnabled,
    toggleVideoRecording,
    executeBurstCapture,
    executeSingleCapture,
  ]);

  // Keyboard shortcut: Spacebar to click photo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (galleryOpen) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleShutterClick();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [galleryOpen, handleShutterClick]);

  // Flip camera or toggle source
  const handleFlipCamera = () => {
    if (sourceMode === 'studio') {
      startCameraStream(undefined, facingMode);
      return;
    }
    if (devices.length > 1) {
      const idx = devices.findIndex((d) => d.deviceId === selectedDeviceId);
      const nextDevice = devices[(idx + 1) % devices.length];
      startCameraStream(nextDevice.deviceId, facingMode);
    } else {
      const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
      setFacingMode(nextFacing);
      startCameraStream(undefined, nextFacing);
    }
  };

  const handleTapFocus = (xPct: number, yPct: number) => {
    setFocusPoint({ x: xPct, y: yPct, key: Date.now() });
    playFocusConfirmSound(soundEnabled);
    window.setTimeout(() => {
      setFocusPoint((curr) => (curr && Date.now() - curr.key >= 1400 ? null : curr));
    }, 1500);
  };

  const cycleTimer = () => {
    const order: TimerSeconds[] = [0, 3, 5, 10];
    setTimerSeconds(order[(order.indexOf(timerSeconds) + 1) % order.length]);
  };

  const cycleFlash = () => {
    const order: FlashMode[] = ['off', 'auto', 'on'];
    setFlashMode(order[(order.indexOf(flashMode) + 1) % order.length]);
  };

  const cycleGrid = () => {
    const order: GridMode[] = ['off', 'thirds', 'golden', 'crosshair'];
    setGridMode(order[(order.indexOf(gridMode) + 1) % order.length]);
  };

  const latestItem = galleryItems[0] ?? null;

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 flex flex-col">
      {/* Top Instrument Bar — 3-Zone Contract */}
      <header className="h-16 px-4 sm:px-6 border-b border-white/10 bg-[#0B0B0E] flex items-center justify-between gap-4 sm:gap-8 shrink-0">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-2.5 shrink-0">
          <Aperture className="w-5 h-5 text-amber-500" />
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
            Optik 4K
          </span>
        </div>

        {/* Zone 2: Resolution & Aspect Ratio Controls */}
        <div className="hidden md:flex items-center gap-5 text-xs font-medium">
          <div className="flex items-center gap-1 bg-white/[0.04] border border-white/10 rounded-lg p-1">
            {RESOLUTION_OPTIONS.map((res) => (
              <button
                key={res.id}
                type="button"
                onClick={() => setResolutionId(res.id)}
                className={`px-2.5 py-1 rounded-md font-mono-tabular transition-colors whitespace-nowrap ${
                  resolutionId === res.id
                    ? 'bg-amber-500 text-zinc-950 font-semibold'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {res.shortLabel}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 bg-white/[0.04] border border-white/10 rounded-lg p-1">
            {ASPECT_RATIOS.map((ar) => (
              <button
                key={ar.id}
                type="button"
                onClick={() => setAspectRatio(ar.id)}
                className={`px-2.5 py-1 rounded-md font-mono-tabular transition-colors whitespace-nowrap ${
                  aspectRatio === ar.id
                    ? 'bg-white/15 text-white font-semibold'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {ar.label}
              </button>
            ))}
          </div>

          <span className="text-xs font-mono-tabular text-zinc-400 whitespace-nowrap">
            {targetDims.width} × {targetDims.height}
          </span>
        </div>

        {/* Zone 3: Primary Action (Gallery) + Essential Hardware Toggles */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
  if (sourceMode === 'camera') {
    stopCameraStream();
    setSourceMode('studio');
  } else {
    startCameraStream();
  }
}}
            className="min-h-[44px] px-3 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/10 text-xs font-medium text-zinc-200 flex items-center gap-1.5 transition-colors whitespace-nowrap"
            title="Switch between Live Camera and Studio Test Scene"
          >
            <Camera className="w-4 h-4 text-amber-400" />
            <span className="hidden sm:inline">
              {sourceMode === 'camera' ? 'Live Cam' : 'Studio Test'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setGalleryInitialId(latestItem?.id ?? null);
              setGalleryOpen(true);
            }}
            className="min-h-[44px] px-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Images className="w-4 h-4" />
            <span>Gallery ({galleryItems.length})</span>
          </button>
        </div>
      </header>

      {/* Secondary Hardware Utility Ribbon (Clean icon + label affordances) */}
      <div className="px-4 sm:px-6 py-2 border-b border-white/10 bg-[#0D0D11] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={cycleFlash}
            className={`min-h-[40px] px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              flashMode !== 'off'
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:text-white'
            }`}
          >
            {flashMode === 'off' ? <ZapOff className="w-3.5 h-3.5" /> : <Zap className="w-3.5 h-3.5" />}
            <span>Flash: {flashMode.toUpperCase()}</span>
          </button>

          <button
            type="button"
            onClick={cycleTimer}
            className={`min-h-[40px] px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              timerSeconds > 0
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:text-white'
            }`}
          >
            <Timer className="w-3.5 h-3.5" />
            <span>{timerSeconds === 0 ? 'Timer: Off' : `Timer: ${timerSeconds}s`}</span>
          </button>

          <button
            type="button"
            onClick={cycleGrid}
            className={`min-h-[40px] px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              gridMode !== 'off'
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:text-white'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5" />
            <span className="capitalize">Grid: {gridMode}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLevel((v) => !v)}
            className={`min-h-[40px] px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              showLevel
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:text-white'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Level</span>
          </button>

          <button
            type="button"
            onClick={() => setShowHistogram((v) => !v)}
            className={`min-h-[40px] px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              showHistogram
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:text-white'
            }`}
          >
            <BarChart2 className="w-3.5 h-3.5" />
            <span>Histogram</span>
          </button>

          <button
            type="button"
            onClick={() => setMirrored((m) => !m)}
            className={`min-h-[40px] px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              mirrored
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:text-white'
            }`}
          >
            <FlipHorizontal className="w-3.5 h-3.5" />
            <span>Mirror</span>
          </button>

          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            className="min-h-[40px] px-3 rounded-lg border border-white/10 bg-white/[0.03] text-zinc-300 hover:text-white text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
            aria-label="Toggle shutter sound"
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{soundEnabled ? 'Sound On' : 'Muted'}</span>
          </button>
        </div>

        {/* Mobile Resolution & Ratio quick switcher */}
        <div className="flex md:hidden items-center gap-2 text-xs font-mono-tabular">
          <button
            type="button"
            onClick={() => {
              const order: ResolutionId[] = ['4k', '2k', '1080p'];
              setResolutionId(order[(order.indexOf(resolutionId) + 1) % order.length]);
            }}
            className="min-h-[36px] px-2.5 rounded bg-amber-500 text-zinc-950 font-semibold"
          >
            {activeResOption.shortLabel}
          </button>
          <button
            type="button"
            onClick={() => {
              const order: AspectRatioId[] = ['16:9', '4:3', '1:1', '9:16'];
              setAspectRatio(order[(order.indexOf(aspectRatio) + 1) % order.length]);
            }}
            className="min-h-[36px] px-2.5 rounded border border-white/15 bg-white/5 text-zinc-200"
          >
            {aspectRatio}
          </button>
        </div>

        {/* Pro Drawer Toggle */}
        <button
          type="button"
          onClick={() => setShowProDrawer((p) => !p)}
          className={`min-h-[40px] px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
            showProDrawer || captureMode === 'pro'
              ? 'border-amber-500 bg-amber-500/15 text-amber-300'
              : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:text-white'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Pro Controls</span>
        </button>
      </div>

      {/* Main Studio Workspace: Viewfinder + Optional Pro Side Panel */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        <div className="flex-1 flex flex-col min-w-0 relative">
          <CameraViewfinder
            videoRef={videoRef}
            studioImgRef={studioImgRef}
            sourceMode={sourceMode}
            studioScene={studioScene}
            onChangeStudioScene={setStudioScene}
            onRequestCamera={() => startCameraStream()}
            cameraError={cameraError}
            aspectRatio={aspectRatio}
            zoom={zoom}
            mirrored={mirrored}
            preset={activePreset}
            filterIntensity={filterIntensity}
            proSettings={proSettings}
            gridMode={gridMode}
            showLevel={showLevel}
            showHistogram={showHistogram}
            histogramData={histogramData}
            countdown={countdown}
            isFlashing={isFlashing}
            isRecording={isRecording}
            recordingSeconds={recordingSeconds}
            burstProgress={burstProgress}
            focusPoint={focusPoint}
            onTapFocus={handleTapFocus}
            onAdjustExposure={(ev) => setProSettings((p) => ({ ...p, exposureEV: ev }))}
          />

          {/* Capture Toast Notification */}
          {lastNotice && (
            <div className="pointer-events-none fixed top-24 left-1/2 -translate-x-1/2 z-40 bg-zinc-900/95 border border-amber-500/40 text-zinc-100 px-4 py-2 rounded-lg shadow-2xl text-xs font-mono-tabular whitespace-nowrap">
              {lastNotice}
            </div>
          )}

          {/* Optical Zoom Dial */}
          <div className="bg-[#0B0B0E] border-t border-white/10 px-4 py-2 flex flex-wrap items-center justify-center gap-4">
            <div className="flex items-center gap-1 bg-white/[0.04] border border-white/10 rounded-lg p-1">
              {ZOOM_PRESETS.map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setZoom(z)}
                  className={`min-h-[34px] px-2.5 rounded-md text-xs font-mono-tabular transition-colors whitespace-nowrap ${
                    Math.abs(zoom - z) < 0.05
                      ? 'bg-amber-500 text-zinc-950 font-semibold'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {z}×
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2.5">
              <span className="text-[11px] font-mono-tabular text-zinc-400">
                Focal {Math.round(24 * zoom)}mm
              </span>
              <input
                type="range"
                min={0.5}
                max={5}
                step={0.1}
                value={zoom}
                onChange={(e) => setZoom(parseFloat(e.target.value))}
                aria-label="Zoom level"
                className="cam-slider w-28 sm:w-36"
              />
            </div>
          </div>
        </div>

        {/* Pro Optical Side Panel */}
        {(showProDrawer || captureMode === 'pro') && (
          <aside className="lg:w-80 border-t lg:border-t-0 lg:border-l border-white/10 bg-[#0B0B0E] p-4 overflow-y-auto shrink-0">
            <ProControlsPanel settings={proSettings} onChange={setProSettings} />
          </aside>
        )}
      </div>

      {/* Bottom Control Deck: Filters + Mode Selector + Shutter */}
      <footer className="border-t border-white/10 bg-[#0C0C0F] px-4 sm:px-6 py-4 space-y-4 shrink-0">
        <FilterStrip
          selectedFilterId={filterId}
          onSelectFilter={setFilterId}
          intensity={filterIntensity}
          onChangeIntensity={setFilterIntensity}
          previewImageSrc={STUDIO_SCENES[studioScene].src}
        />

        {/* Mode Switcher + Shutter Row */}
        <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-4">
          {/* Left: Latest Capture Thumbnail */}
          <div className="flex items-center gap-3 min-w-[100px]">
            <button
              type="button"
              onClick={() => {
                setGalleryInitialId(latestItem?.id ?? null);
                setGalleryOpen(true);
              }}
              className="relative w-12 h-12 rounded-xl overflow-hidden border border-white/15 bg-zinc-900 hover:border-amber-500 transition-colors flex items-center justify-center shrink-0"
              aria-label="Open captured photos"
            >
              {latestItem ? (
                <img
                  src={latestItem.thumbnailUrl}
                  alt="Latest capture"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Images className="w-5 h-5 text-zinc-500" />
              )}
            </button>
            <div className="hidden sm:block text-left">
              <div className="text-xs font-medium text-zinc-200 whitespace-nowrap">
                {activeResOption.label}
              </div>
              <div className="text-[11px] font-mono-tabular text-zinc-400 whitespace-nowrap">
                {targetDims.width}×{targetDims.height}
              </div>
            </div>
          </div>

          {/* Center: Mode Tabs + Tactile Shutter Trigger */}
          <div className="flex flex-col items-center gap-3">
            <div className="flex items-center gap-1 bg-white/[0.04] border border-white/10 rounded-lg p-1">
              {(
                [
                  { id: 'photo', label: 'Photo', icon: Camera },
                  { id: 'burst', label: 'Burst', icon: Layers },
                  { id: 'video', label: 'Video', icon: Video },
                  { id: 'pro', label: 'Pro', icon: SlidersHorizontal },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                const active = captureMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setCaptureMode(m.id);
                      if (m.id === 'pro') setShowProDrawer(true);
                    }}
                    className={`min-h-[36px] px-3 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-zinc-100 text-zinc-950 font-semibold'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={handleShutterClick}
                disabled={isCapturing || countdown !== null}
                aria-label={
                  captureMode === 'video'
                    ? isRecording
                      ? 'Stop video recording'
                      : 'Start video recording'
                    : 'Click 4K photo'
                }
                className="group relative w-[68px] h-[68px] rounded-full border-[3px] border-white/90 p-1 flex items-center justify-center transition-transform active:scale-95 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-500"
              >
                {captureMode === 'video' ? (
                  <span
                    className={`transition-all duration-150 ${
                      isRecording
                        ? 'w-6 h-6 rounded-sm bg-red-500'
                        : 'w-full h-full rounded-full bg-red-600 group-hover:bg-red-500'
                    }`}
                  />
                ) : (
                  <span className="w-full h-full rounded-full bg-white group-hover:bg-amber-400 transition-colors flex items-center justify-center">
                    <span className="text-[10px] font-mono-tabular font-bold text-zinc-950">
                      {activeResOption.shortLabel}
                    </span>
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Right: Camera Flip / Device Switcher */}
          <div className="flex items-center justify-end gap-2 min-w-[100px]">
            {devices.length > 1 && sourceMode === 'camera' && (
              <select
                value={selectedDeviceId}
                onChange={(e) => startCameraStream(e.target.value, facingMode)}
                aria-label="Select camera device"
                className="hidden xl:block max-w-[140px] bg-white/[0.05] border border-white/10 rounded-lg px-2.5 py-2 text-xs text-zinc-200 truncate"
              >
                {devices.map((d, idx) => (
                  <option key={d.deviceId} value={d.deviceId} className="bg-zinc-900">
                    {d.label || `Camera ${idx + 1}`}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={handleFlipCamera}
              className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-white/15 bg-white/[0.05] hover:bg-white/10 text-zinc-200 flex items-center gap-2 transition-colors whitespace-nowrap"
              title="Switch camera lens or enable live camera"
            >
              <RefreshCw className="w-4 h-4" />
              <span className="hidden sm:inline text-xs font-medium">
                {sourceMode === 'camera' ? 'Switch Cam' : 'Use Camera'}
              </span>
            </button>
          </div>
        </div>
      </footer>

      {/* Fullscreen 4K Gallery Lightbox */}
      <GalleryModal
        isOpen={galleryOpen}
        items={galleryItems}
        initialSelectedId={galleryInitialId}
        onClose={() => setGalleryOpen(false)}
        onDelete={async (id) => {
          await deleteMediaItem(id);
          setGalleryItems((prev) => prev.filter((item) => item.id !== id));
        }}
        onClearAll={async () => {
          await clearAllMedia();
          setGalleryItems([]);
        }}
      />
    </div>
  );
}
