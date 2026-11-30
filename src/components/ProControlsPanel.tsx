import React from 'react';
import { RotateCcw } from 'lucide-react';
import { DEFAULT_PRO_SETTINGS, ProSettings } from '../types/camera';

interface ProControlsPanelProps {
  settings: ProSettings;
  onChange: (next: ProSettings) => void;
}

export const ProControlsPanel: React.FC<ProControlsPanelProps> = ({
  settings,
  onChange,
}) => {
  const update = (key: keyof ProSettings, val: number) => {
    onChange({ ...settings, [key]: val });
  };

  const rows: {
    key: keyof ProSettings;
    label: string;
    min: number;
    max: number;
    step: number;
    format: (v: number) => string;
  }[] = [
    {
      key: 'clarity4k',
      label: '4K Clarity & Sharpen',
      min: 0,
      max: 100,
      step: 5,
      format: (v) => `${v}%`,
    },
    {
      key: 'exposureEV',
      label: 'Exposure (EV)',
      min: -2,
      max: 2,
      step: 0.1,
      format: (v) => (v >= 0 ? `+${v.toFixed(1)}` : v.toFixed(1)),
    },
    {
      key: 'contrast',
      label: 'Contrast',
      min: -40,
      max: 50,
      step: 2,
      format: (v) => (v > 0 ? `+${v}` : `${v}`),
    },
    {
      key: 'saturation',
      label: 'Saturation',
      min: -50,
      max: 50,
      step: 2,
      format: (v) => (v > 0 ? `+${v}` : `${v}`),
    },
    {
      key: 'warmth',
      label: 'White Balance',
      min: 2800,
      max: 7500,
      step: 100,
      format: (v) => `${v}K`,
    },
    {
      key: 'vignette',
      label: 'Lens Vignette',
      min: 0,
      max: 100,
      step: 5,
      format: (v) => `${v}%`,
    },
  ];

  return (
    <div className="bg-[#111115] border border-white/10 rounded-xl p-4 space-y-3.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-zinc-100">Manual Optical & 4K ISP</span>
        <button
          type="button"
          onClick={() => onChange({ ...DEFAULT_PRO_SETTINGS })}
          className="min-h-[36px] px-2.5 rounded-md text-[11px] font-medium text-zinc-400 hover:text-white hover:bg-white/10 flex items-center gap-1.5 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
        {rows.map((row) => (
          <div key={row.key} className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-zinc-400">{row.label}</span>
              <span className="font-mono-tabular text-amber-400">
                {row.format(settings[row.key])}
              </span>
            </div>
            <input
              type="range"
              min={row.min}
              max={row.max}
              step={row.step}
              value={settings[row.key]}
              onChange={(e) => update(row.key, parseFloat(e.target.value))}
              aria-label={row.label}
              className="cam-slider w-full"
            />
          </div>
        ))}
      </div>
    </div>
  );
};
