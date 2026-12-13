import React, { useEffect, useRef } from 'react';
import { Clock } from 'lucide-react';
import { sfx } from '../utils/sound';

export default function TimerBar({ timer, label, soundEnabled = true }) {
  const lastBeep = useRef(null);
  const remaining = timer?.remaining || 0;
  const total = Math.max(1, timer?.total || 1);
  const pct = Math.min(100, Math.max(0, (remaining / total) * 100));
  const isDanger = timer?.running && remaining > 0 && remaining <= 10;

  useEffect(() => {
    if (!soundEnabled || !timer?.running || remaining <= 0) return;
    if (lastBeep.current !== remaining) {
      lastBeep.current = remaining;
      if (isDanger) {
        sfx.heartbeat();
      } else {
        sfx.tick();
      }
    }
  }, [remaining, isDanger, timer?.running, soundEnabled]);

  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return (
    <div
      className={`rounded-2xl p-3.5 border transition-all ${
        isDanger
          ? 'bg-rose-950/60 border-rose-500/60 animate-danger-pulse'
          : 'bg-slate-900/80 border-slate-800'
      }`}
    >
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
          <Clock className={`w-4 h-4 ${isDanger ? 'text-rose-400' : 'text-amber-400'}`} />
          <span>{label}</span>
          {!timer?.running && remaining > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px]">
              متوقف مؤقتاً
            </span>
          )}
        </div>
        <div
          className={`text-xl font-black tabular-nums tracking-wider ${
            isDanger ? 'text-rose-400' : 'text-white'
          }`}
        >
          {formatted}
        </div>
      </div>

      <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            isDanger ? 'bg-rose-500' : 'bg-gradient-to-l from-amber-400 to-rose-500'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
