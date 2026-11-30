import React from 'react';
import { HistogramData } from '../utils/imageProcessing';

interface HistogramHUDProps {
  data: HistogramData;
}

export const HistogramHUD: React.FC<HistogramHUDProps> = ({ data }) => {
  const width = 128;
  const height = 46;
  const bins = data.l.length || 32;

  const buildPath = (values: number[]) => {
    if (!values.length) return '';
    const step = width / (values.length - 1);
    const pts = values.map((v, i) => {
      const x = (i * step).toFixed(1);
      const y = (height - Math.min(1, v) * (height - 4)).toFixed(1);
      return `${x},${y}`;
    });
    return `M 0,${height} L ${pts.join(' L ')} L ${width},${height} Z`;
  };

  return (
    <div
      className="bg-black/65 backdrop-blur-md border border-white/10 rounded-lg p-2 select-none pointer-events-none"
      aria-label="Live RGB luminance histogram"
    >
      <div className="flex items-center justify-between mb-1 px-0.5">
        <span className="text-[10px] font-mono-tabular text-zinc-400 tracking-wider">HIST</span>
        <span className="text-[10px] font-mono-tabular text-zinc-400">RGBL</span>
      </div>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block overflow-visible">
        <line x1={width * 0.25} y1={0} x2={width * 0.25} y2={height} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <line x1={width * 0.5} y1={0} x2={width * 0.5} y2={height} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <line x1={width * 0.75} y1={0} x2={width * 0.75} y2={height} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <path d={buildPath(data.r)} fill="rgba(239, 68, 68, 0.28)" />
        <path d={buildPath(data.g)} fill="rgba(34, 197, 94, 0.26)" />
        <path d={buildPath(data.b)} fill="rgba(59, 130, 246, 0.28)" />
        <path
          d={buildPath(data.l)}
          fill="rgba(255, 255, 255, 0.14)"
          stroke="rgba(255, 255, 255, 0.6)"
          strokeWidth="1"
        />
        {bins === 0 && null}
      </svg>
    </div>
  );
};
