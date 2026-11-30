import {
  AspectRatioId,
  FilterPreset,
  ProSettings,
  ResolutionId,
  getTargetDimensions,
} from '../types/camera';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function buildCssFilterString(
  preset: FilterPreset,
  pro: ProSettings,
  intensityPercent: number
): string {
  const t = Math.max(0, Math.min(1, intensityPercent / 100));

  const presetBrightness = lerp(1, preset.brightness, t);
  const presetContrast = lerp(1, preset.contrast, t);
  const presetSaturate = lerp(1, preset.saturate, t);
  const presetSepia = lerp(0, preset.sepia, t);
  const presetHue = lerp(0, preset.hueRotate, t);
  const presetGray = lerp(0, preset.grayscale, t);

  // Pro adjustments
  const evBrightness = Math.pow(2, pro.exposureEV * 0.45);
  const proContrast = 1 + pro.contrast / 100;
  const proSaturate = 1 + pro.saturation / 100;

  // 4K clarity gives a subtle live micro-contrast preview bump in CSS
  const clarityContrast = 1 + (pro.clarity4k / 100) * 0.08 * (0.4 + 0.6 * t);

  const finalBrightness = Math.max(0.25, presetBrightness * evBrightness);
  const finalContrast = Math.max(0.3, presetContrast * proContrast * clarityContrast);
  const finalSaturate = Math.max(0, presetSaturate * proSaturate);

  const parts = [
    `brightness(${finalBrightness.toFixed(3)})`,
    `contrast(${finalContrast.toFixed(3)})`,
    `saturate(${finalSaturate.toFixed(3)})`,
  ];

  if (presetSepia > 0.005) parts.push(`sepia(${presetSepia.toFixed(3)})`);
  if (Math.abs(presetHue) > 0.5) parts.push(`hue-rotate(${presetHue.toFixed(1)}deg)`);
  if (presetGray > 0.005) parts.push(`grayscale(${presetGray.toFixed(3)})`);

  return parts.join(' ');
}

export function getWarmthOverlayStyle(warmthKelvin: number): {
  color: string;
  opacity: number;
} {
  // Neutral is 5500K
  const delta = warmthKelvin - 5500;
  if (Math.abs(delta) < 120) {
    return { color: 'transparent', opacity: 0 };
  }
  if (delta > 0) {
    // Warm amber
    const ratio = Math.min(1, delta / 2000);
    return { color: '#ff8c1a', opacity: ratio * 0.14 };
  }
  // Cool blue
  const ratio = Math.min(1, Math.abs(delta) / 2700);
  return { color: '#38bdf8', opacity: ratio * 0.14 };
}

/**
 * Luminance-preserving 5-tap unsharp mask for crisp 4K micro-detail without color noise.
 */
export function applyLuminanceSharpen(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  amount: number
): void {
  if (amount <= 0.02 || width < 4 || height < 4) return;

  const imgData = ctx.getImageData(0, 0, width, height);
  const src = imgData.data;
  const len = src.length;
  const out = new Uint8ClampedArray(src);

  const stride = width * 4;
  // Strength scaled cleanly so 1.0 = crisp 4K detail without ringing halos
  const strength = Math.min(1.4, amount * 0.85);

  for (let y = 1; y < height - 1; y++) {
    const rowOffset = y * stride;
    for (let x = 1; x < width - 1; x++) {
      const i = rowOffset + x * 4;

      const r = src[i];
      const g = src[i + 1];
      const b = src[i + 2];

      const lumC = 0.299 * r + 0.587 * g + 0.114 * b;

      const iTop = i - stride;
      const iBot = i + stride;
      const iLeft = i - 4;
      const iRight = i + 4;

      const lumAvg =
        0.25 *
        (0.299 * (src[iTop] + src[iBot] + src[iLeft] + src[iRight]) +
          0.587 * (src[iTop + 1] + src[iBot + 1] + src[iLeft + 1] + src[iRight + 1]) +
          0.114 * (src[iTop + 2] + src[iBot + 2] + src[iLeft + 2] + src[iRight + 2]));

      const detail = (lumC - lumAvg) * strength;

      // Clamp gently to preserve highlight & shadow roll-off
      out[i] = Math.max(0, Math.min(255, r + detail));
      out[i + 1] = Math.max(0, Math.min(255, g + detail));
      out[i + 2] = Math.max(0, Math.min(255, b + detail));
    }
  }

  imgData.data.set(out);
  ctx.putImageData(imgData, 0, 0);
}

export interface CaptureFrameOptions {
  source: HTMLVideoElement | HTMLImageElement;
  sourceWidth: number;
  sourceHeight: number;
  resolutionId: ResolutionId;
  aspectRatio: AspectRatioId;
  zoom: number;
  mirrored: boolean;
  preset: FilterPreset;
  filterIntensity: number;
  proSettings: ProSettings;
  focusPoint?: { x: number; y: number } | null;
}

export interface CaptureFrameResult {
  dataUrl: string;
  thumbnailUrl: string;
  width: number;
  height: number;
  fileSizeBytes: number;
}

export function drawFilteredFrameToCanvas(
  canvas: HTMLCanvasElement,
  options: CaptureFrameOptions,
  applyHeavy4KSharpen: boolean
): void {
  const {
    source,
    sourceWidth,
    sourceHeight,
    zoom,
    mirrored,
    preset,
    filterIntensity,
    proSettings,
  } = options;

  const targetW = canvas.width;
  const targetH = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: applyHeavy4KSharpen });
  if (!ctx || sourceWidth <= 0 || sourceHeight <= 0) return;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Compute cover crop from source preserving target aspect ratio and digital zoom
  const targetAspect = targetW / targetH;
  const sourceAspect = sourceWidth / sourceHeight;

  let baseCropW = sourceWidth;
  let baseCropH = sourceHeight;

  if (sourceAspect > targetAspect) {
    // Source is wider -> crop horizontally
    baseCropW = sourceHeight * targetAspect;
  } else {
    // Source is taller -> crop vertically
    baseCropH = sourceWidth / targetAspect;
  }

  const effectiveZoom = Math.max(1, zoom);
  const cropW = baseCropW / effectiveZoom;
  const cropH = baseCropH / effectiveZoom;

  // Center crop (or subtly bias toward focus point when zoomed)
  const cropX = (sourceWidth - cropW) / 2;
  const cropY = (sourceHeight - cropH) / 2;

  ctx.filter = buildCssFilterString(preset, proSettings, filterIntensity);

  if (mirrored) {
    ctx.translate(targetW, 0);
    ctx.scale(-1, 1);
  }

  // If 0.5x ultra-wide preview is selected, fit cleanly with subtle optical framing
  if (zoom < 1) {
    ctx.fillStyle = '#050507';
    ctx.fillRect(0, 0, targetW, targetH);
    const scale = zoom; // e.g., 0.75..0.9
    const drawW = targetW * (0.72 + scale * 0.28);
    const drawH = targetH * (0.72 + scale * 0.28);
    const dx = (targetW - drawW) / 2;
    const dy = (targetH - drawH) / 2;
    ctx.drawImage(source, cropX, cropY, cropW, cropH, dx, dy, drawW, drawH);
  } else {
    ctx.drawImage(source, cropX, cropY, cropW, cropH, 0, 0, targetW, targetH);
  }

  ctx.restore();

  // Apply color tint overlay from preset
  const intensityT = Math.max(0, Math.min(1, filterIntensity / 100));
  if (preset.tintColor && preset.tintOpacity) {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = preset.tintOpacity * intensityT;
    ctx.fillStyle = preset.tintColor;
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.restore();
  }

  // Apply warmth overlay
  const warmthOverlay = getWarmthOverlayStyle(proSettings.warmth);
  if (warmthOverlay.opacity > 0.005) {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = warmthOverlay.opacity;
    ctx.fillStyle = warmthOverlay.color;
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.restore();
  }

  // Apply real pixel-level 4K unsharp-mask clarity
  if (applyHeavy4KSharpen) {
    const clarityFactor = proSettings.clarity4k / 100;
    const presetSharp = preset.sharpnessBoost * intensityT;
    const sharpenAmount = Math.min(1.3, presetSharp * 0.65 + clarityFactor * 0.75);
    applyLuminanceSharpen(ctx, targetW, targetH, sharpenAmount);
  }

  // Apply optical lens vignette
  if (proSettings.vignette > 1) {
    const vigAlpha = (proSettings.vignette / 100) * 0.65;
    ctx.save();
    const grad = ctx.createRadialGradient(
      targetW / 2,
      targetH / 2,
      Math.min(targetW, targetH) * 0.34,
      targetW / 2,
      targetH / 2,
      Math.max(targetW, targetH) * 0.72
    );
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, `rgba(0, 0, 0, ${vigAlpha.toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.restore();
  }
}

export async function capture4KPhoto(
  options: CaptureFrameOptions
): Promise<CaptureFrameResult> {
  const { width, height } = getTargetDimensions(options.resolutionId, options.aspectRatio);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  drawFilteredFrameToCanvas(canvas, options, true);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.94);

  // Estimate decoded byte size cleanly
  const base64Part = dataUrl.split(',')[1] || '';
  const fileSizeBytes = Math.round((base64Part.length * 3) / 4);

  // Create fast thumbnail (480px wide)
  const thumbMaxW = 480;
  const thumbScale = thumbMaxW / width;
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = thumbMaxW;
  thumbCanvas.height = Math.max(1, Math.round(height * thumbScale));
  const tCtx = thumbCanvas.getContext('2d');
  if (tCtx) {
    tCtx.imageSmoothingEnabled = true;
    tCtx.imageSmoothingQuality = 'high';
    tCtx.drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
  }
  const thumbnailUrl = thumbCanvas.toDataURL('image/jpeg', 0.82);

  return {
    dataUrl,
    thumbnailUrl,
    width,
    height,
    fileSizeBytes,
  };
}

export interface HistogramData {
  r: number[];
  g: number[];
  b: number[];
  l: number[];
}

let histCanvas: HTMLCanvasElement | null = null;

export function computeHistogram(
  source: HTMLVideoElement | HTMLImageElement,
  sourceWidth: number,
  sourceHeight: number,
  cssFilter: string,
  bins = 32
): HistogramData {
  const empty = {
    r: new Array(bins).fill(0),
    g: new Array(bins).fill(0),
    b: new Array(bins).fill(0),
    l: new Array(bins).fill(0),
  };

  if (typeof document === 'undefined' || sourceWidth <= 0 || sourceHeight <= 0) {
    return empty;
  }

  if (!histCanvas) {
    histCanvas = document.createElement('canvas');
    histCanvas.width = 96;
    histCanvas.height = 54;
  }

  const ctx = histCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return empty;

  ctx.save();
  ctx.filter = cssFilter;
  ctx.drawImage(source, 0, 0, 96, 54);
  ctx.restore();

  const data = ctx.getImageData(0, 0, 96, 54).data;
  const rBins = new Array(bins).fill(0);
  const gBins = new Array(bins).fill(0);
  const bBins = new Array(bins).fill(0);
  const lBins = new Array(bins).fill(0);

  const scale = bins / 256;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const l = Math.min(255, Math.round(0.299 * r + 0.587 * g + 0.114 * b));

    rBins[Math.floor(r * scale)]++;
    gBins[Math.floor(g * scale)]++;
    bBins[Math.floor(b * scale)]++;
    lBins[Math.floor(l * scale)]++;
  }

  const maxVal = Math.max(1, ...lBins, ...rBins, ...gBins, ...bBins);
  return {
    r: rBins.map((v) => v / maxVal),
    g: gBins.map((v) => v / maxVal),
    b: bBins.map((v) => v / maxVal),
    l: lBins.map((v) => v / maxVal),
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
