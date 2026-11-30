import React from 'react';
import { FILTER_PRESETS, FilterId, ProSettings } from '../types/camera';
import { buildCssFilterString } from '../utils/imageProcessing';
import { STUDIO_SCENES } from './CameraViewfinder';

interface FilterStripProps {
  selectedFilterId: FilterId;
  onSelectFilter: (id: FilterId) => void;
  intensity: number;
  onChangeIntensity: (val: number) => void;
  previewImageSrc?: string;
}

export const FilterStrip: React.FC<FilterStripProps> = ({
  selectedFilterId,
  onSelectFilter,
  intensity,
  onChangeIntensity,
  previewImageSrc,
}) => {
  const thumbSrc = previewImageSrc || STUDIO_SCENES.daylight.src;
  const activePreset = FILTER_PRESETS.find((p) => p.id === selectedFilterId) ?? FILTER_PRESETS[0];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-zinc-200 whitespace-nowrap">
            Filter: {activePreset.name}
          </span>
          <span className="text-xs text-zinc-500 truncate hidden sm:inline">
            · {activePreset.subtitle}
          </span>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <span className="text-[11px] font-mono-tabular text-zinc-400">
            Strength {intensity}%
          </span>
          <input
            type="range"
            min={0}
            max={100}
            value={intensity}
            onChange={(e) => onChangeIntensity(Number(e.target.value))}
            aria-label="Filter strength"
            className="cam-slider w-24 sm:w-28"
          />
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {FILTER_PRESETS.map((preset) => {
          const isSelected = preset.id === selectedFilterId;
          const neutralPro: ProSettings = {
            exposureEV: 0,
            contrast: 0,
            saturation: 0,
            warmth: 5500,
            clarity4k: preset.id === '4k-ultra' ? 75 : 30,
            vignette: 0,
          };
          const thumbFilter = buildCssFilterString(preset, neutralPro, 100);

          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectFilter(preset.id)}
              className={`group shrink-0 flex flex-col items-center gap-1.5 p-1 rounded-lg border transition-colors min-w-[74px] min-h-[44px] ${
                isSelected
                  ? 'border-amber-500 bg-amber-500/10'
                  : 'border-white/10 bg-white/[0.03] hover:border-white/25'
              }`}
            >
              <div className="relative w-16 h-11 rounded overflow-hidden bg-zinc-900">
                <img
                  src={thumbSrc}
                  alt={preset.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                  style={{ filter: thumbFilter }}
                />
                {preset.tintColor && preset.tintOpacity ? (
                  <div
                    className="absolute inset-0 mix-blend-soft-light pointer-events-none"
                    style={{ backgroundColor: preset.tintColor, opacity: preset.tintOpacity }}
                  />
                ) : null}
              </div>
              <span
                className={`text-[11px] font-medium whitespace-nowrap ${
                  isSelected ? 'text-amber-400' : 'text-zinc-300 group-hover:text-white'
                }`}
              >
                {preset.name}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
