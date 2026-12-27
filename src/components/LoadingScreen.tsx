import React, { useEffect, useRef, useState } from 'react';
import { Bus, TrainFront } from 'lucide-react';

interface LoadingScreenProps {
  onFinished: () => void;
}

const LOADING_STAGES = [
  { pct: 16, text: 'Memuat peta luas DKI Jakarta...' },
  { pct: 38, text: 'Membangun rute & stasiun KRL / KAI / MRT...' },
  { pct: 64, text: 'Menyiapkan armada Bus SHD & Kereta bertekstur...' },
  { pct: 86, text: 'Menyalakan langit, awan & pencahayaan 3D...' },
  { pct: 100, text: 'Siap berangkat!' },
];

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ onFinished }) => {
  const [progress, setProgress] = useState(0);
  const [fading, setFading] = useState(false);
  const onFinishedRef = useRef(onFinished);
  onFinishedRef.current = onFinished;

  useEffect(() => {
    let pct = 0;
    let fadeTimeout: number | undefined;
    const timer = window.setInterval(() => {
      pct = Math.min(100, pct + 4.2);
      setProgress(pct);
      if (pct >= 100) {
        window.clearInterval(timer);
        setFading(true);
        fadeTimeout = window.setTimeout(() => {
          onFinishedRef.current();
        }, 420);
      }
    }, 65);
    return () => {
      window.clearInterval(timer);
      if (fadeTimeout !== undefined) window.clearTimeout(fadeTimeout);
    };
  }, []);

  const stage =
    LOADING_STAGES.find((s) => progress <= s.pct) ||
    LOADING_STAGES[LOADING_STAGES.length - 1];

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#060b13] px-6 text-center transition-opacity duration-400 ${
        fading ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Subtle geometric dual-vehicle skyline emblem */}
      <div className="mb-5 flex items-center gap-4">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-500/12 text-amber-400 shadow-lg">
          <Bus className="h-7 w-7" />
        </div>
        <div className="h-8 w-px bg-white/15" />
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-sky-400/35 bg-sky-500/12 text-sky-400 shadow-lg">
          <TrainFront className="h-7 w-7" />
        </div>
      </div>

      {/* Exact requested game title & author credit */}
      <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white">
        Simulator kendaraan
      </h1>
      <p className="mt-2 text-sm sm:text-base font-semibold tracking-wider text-amber-400">
        by:totok susanto
      </p>

      {/* Progress Bar */}
      <div className="mt-9 w-full max-w-sm">
        <div className="h-2.5 w-full overflow-hidden rounded-full border border-white/12 bg-white/8">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-500 via-yellow-400 to-sky-400 transition-[width] duration-100 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="mt-3 flex items-center justify-between text-xs">
          <span className="text-slate-300">{stage.text}</span>
          <span className="font-mono-num font-bold text-amber-400">
            {Math.round(progress)}%
          </span>
        </div>
      </div>
    </div>
  );
};
