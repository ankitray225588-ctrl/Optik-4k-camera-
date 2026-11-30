export type FilterId =
  | '4k-ultra'
  | 'natural'
  | 'cine-4k'
  | 'portra'
  | 'mono-silver'
  | 'vivid-hdr'
  | 'noir'
  | 'golden'
  | 'cool-crisp';

export interface FilterPreset {
  id: FilterId;
  name: string;
  subtitle: string;
  /** CSS filter parameters at 100% intensity */
  brightness: number; // baseline 1.0
  contrast: number; // baseline 1.0
  saturate: number; // baseline 1.0
  sepia: number; // baseline 0
  hueRotate: number; // degrees
  grayscale: number; // baseline 0
  /** Extra 4K unsharp-mask / micro-clarity boost (0 to 1.2) */
  sharpnessBoost: number;
  /** Color grading overlay tint */
  tintColor?: string;
  tintOpacity?: number;
}

export type ResolutionId = '4k' | '2k' | '1080p';

export type AspectRatioId = '16:9' | '4:3' | '1:1' | '9:16';

export type CaptureMode = 'photo' | 'burst' | 'video' | 'pro';

export type GridMode = 'off' | 'thirds' | 'golden' | 'crosshair';

export type FlashMode = 'off' | 'auto' | 'on';

export type TimerSeconds = 0 | 3 | 5 | 10;

export type StudioSceneId = 'daylight' | 'stilllife';

export interface ProSettings {
  exposureEV: number; // -2.0 to +2.0
  contrast: number; // -50 to +50
  saturation: number; // -50 to +50
  warmth: number; // 2800K to 7500K (5500K neutral)
  clarity4k: number; // 0 to 100
  vignette: number; // 0 to 100
}

export interface ExifData {
  iso: number;
  shutter: string;
  aperture: string;
  focalLength: string;
  mode: string;
  zoom: string;
}

export interface CapturedMedia {
  id: string;
  type: 'photo' | 'video';
  dataUrl: string;
  thumbnailUrl: string;
  width: number;
  height: number;
  resolutionId: ResolutionId;
  resolutionLabel: string;
  filterId: FilterId;
  filterName: string;
  aspectRatio: AspectRatioId;
  timestamp: number;
  fileSizeBytes: number;
  durationSec?: number;
  exif: ExifData;
}

export const DEFAULT_PRO_SETTINGS: ProSettings = {
  exposureEV: 0,
  contrast: 0,
  saturation: 0,
  warmth: 5500,
  clarity4k: 65,
  vignette: 12,
};

export const FILTER_PRESETS: FilterPreset[] = [
  {
    id: '4k-ultra',
    name: '4K Ultra',
    subtitle: 'HDR Clarity & Edge Crisp',
    brightness: 1.04,
    contrast: 1.18,
    saturate: 1.16,
    sepia: 0,
    hueRotate: 0,
    grayscale: 0,
    sharpnessBoost: 0.95,
  },
  {
    id: 'natural',
    name: 'Natural',
    subtitle: 'True Sensor Output',
    brightness: 1.0,
    contrast: 1.0,
    saturate: 1.0,
    sepia: 0,
    hueRotate: 0,
    grayscale: 0,
    sharpnessBoost: 0.25,
  },
  {
    id: 'cine-4k',
    name: 'Cine 4K',
    subtitle: 'Filmic Teal & Amber',
    brightness: 0.98,
    contrast: 1.2,
    saturate: 1.08,
    sepia: 0.12,
    hueRotate: -6,
    grayscale: 0,
    sharpnessBoost: 0.7,
    tintColor: '#0e7490',
    tintOpacity: 0.08,
  },
  {
    id: 'vivid-hdr',
    name: 'Vivid HDR',
    subtitle: 'Rich Color Pop',
    brightness: 1.06,
    contrast: 1.22,
    saturate: 1.38,
    sepia: 0,
    hueRotate: 0,
    grayscale: 0,
    sharpnessBoost: 0.8,
  },
  {
    id: 'portra',
    name: 'Portra',
    subtitle: 'Warm Skin & Soft Tone',
    brightness: 1.05,
    contrast: 1.04,
    saturate: 1.06,
    sepia: 0.16,
    hueRotate: -4,
    grayscale: 0,
    sharpnessBoost: 0.4,
    tintColor: '#f59e0b',
    tintOpacity: 0.06,
  },
  {
    id: 'golden',
    name: 'Golden',
    subtitle: 'Sunset Amber Glow',
    brightness: 1.04,
    contrast: 1.1,
    saturate: 1.22,
    sepia: 0.28,
    hueRotate: -8,
    grayscale: 0,
    sharpnessBoost: 0.55,
    tintColor: '#ea580c',
    tintOpacity: 0.09,
  },
  {
    id: 'cool-crisp',
    name: 'Nordic',
    subtitle: 'Cool Daylight Sharp',
    brightness: 1.03,
    contrast: 1.14,
    saturate: 0.92,
    sepia: 0,
    hueRotate: 8,
    grayscale: 0,
    sharpnessBoost: 0.85,
    tintColor: '#2563eb',
    tintOpacity: 0.07,
  },
  {
    id: 'mono-silver',
    name: 'Silver B&W',
    subtitle: 'Monochrome Grain',
    brightness: 1.02,
    contrast: 1.26,
    saturate: 0,
    sepia: 0.05,
    hueRotate: 0,
    grayscale: 1,
    sharpnessBoost: 0.85,
  },
  {
    id: 'noir',
    name: 'Obsidian',
    subtitle: 'High-Contrast Noir',
    brightness: 0.94,
    contrast: 1.48,
    saturate: 0,
    sepia: 0,
    hueRotate: 0,
    grayscale: 1,
    sharpnessBoost: 0.95,
  },
];

export const RESOLUTION_OPTIONS: {
  id: ResolutionId;
  label: string;
  shortLabel: string;
  longEdge: number;
  description: string;
}[] = [
  {
    id: '4k',
    label: '4K UHD',
    shortLabel: '4K',
    longEdge: 3840,
    description: '3840 × 2160 · 8.3 MP',
  },
  {
    id: '2k',
    label: '2K QHD',
    shortLabel: '2K',
    longEdge: 2560,
    description: '2560 × 1440 · 3.7 MP',
  },
  {
    id: '1080p',
    label: '1080p FHD',
    shortLabel: 'HD',
    longEdge: 1920,
    description: '1920 × 1080 · 2.1 MP',
  },
];

export const ASPECT_RATIOS: { id: AspectRatioId; label: string; ratio: number }[] = [
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '9:16', label: '9:16', ratio: 9 / 16 },
];

export function getTargetDimensions(
  resolutionId: ResolutionId,
  aspectRatio: AspectRatioId
): { width: number; height: number } {
  const res = RESOLUTION_OPTIONS.find((r) => r.id === resolutionId) ?? RESOLUTION_OPTIONS[0];
  const longEdge = res.longEdge;

  switch (aspectRatio) {
    case '16:9':
      return { width: longEdge, height: Math.round((longEdge * 9) / 16) };
    case '4:3':
      return { width: longEdge, height: Math.round((longEdge * 3) / 4) };
    case '1:1': {
      // Keep ~8.3MP equivalent square for 4K (2880x2880) or proportional
      const side = Math.round(longEdge * 0.75);
      return { width: side, height: side };
    }
    case '9:16':
      return { width: Math.round((longEdge * 9) / 16), height: longEdge };
  }
}
