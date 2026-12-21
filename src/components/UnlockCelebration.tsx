import React, { useEffect, useMemo, useRef } from 'react';
import { soundFx } from '../audio/soundFx';

export interface UnlockCelebrationData {
  title: string;
  subtitle: string;
  kind: 'hero' | 'coins' | 'item';
  icon?: string;
}

interface UnlockCelebrationProps {
  data: UnlockCelebrationData;
  onClose: () => void;
}

const SPARK_COLORS = ['#FACC15', '#38BDF8', '#FDE047', '#E2E8F0', '#FB923C'];

export const UnlockCelebration: React.FC<UnlockCelebrationProps> = ({ data, onClose }) => {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const sparks = useMemo(
    () =>
      Array.from({ length: 14 }, (_, idx) => {
        const angle = (idx / 14) * Math.PI * 2 + (idx % 2) * 0.14;
        const dist = 68 + (idx % 4) * 8; // 68-92px subtle framing spread
        return {
          id: idx,
          tx: `${Math.round(Math.cos(angle) * dist)}px`,
          ty: `${Math.round(Math.sin(angle) * dist)}px`,
          color: SPARK_COLORS[idx % SPARK_COLORS.length],
          delay: `${(idx % 3) * 30}ms`,
        };
      }),
    []
  );

  useEffect(() => {
    soundFx.unlock();
    soundFx.playVictoryFanfare();

    const timer = window.setTimeout(() => {
      onCloseRef.current();
    }, 3800);
    return () => window.clearTimeout(timer);
  }, []);

  const badgeIcon =
    data.icon ?? (data.kind === 'hero' ? '⚡' : data.kind === 'coins' ? '🪙' : '✨');

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={data.title}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-xs animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-xs rounded-2xl bg-[#0c1118]/85 backdrop-blur-xl border border-white/15 p-5 text-center text-white shadow-[0_18px_48px_rgba(2,6,23,0.65)] animate-pop-in overflow-visible"
      >
        {/* Subtle 14-Spark Hairline Accent */}
        <div className="pointer-events-none absolute left-1/2 top-1/2 z-0">
          {sparks.map((s) => (
            <span
              key={s.id}
              className="absolute left-0 top-0 w-[2px] h-[7px] rounded-full animate-particle-burst"
              style={
                {
                  backgroundColor: s.color,
                  animationDelay: s.delay,
                  '--tx': s.tx,
                  '--ty': s.ty,
                } as React.CSSProperties
              }
            />
          ))}
        </div>

        {/* Compact UNLOCKED Pill Header */}
        <div className="relative z-10 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[10px] font-extrabold uppercase tracking-widest text-amber-300 mb-3">
          <span aria-hidden="true">{badgeIcon}</span>
          <span>UNLOCKED</span>
        </div>

        <h3 className="relative z-10 font-display text-xl font-bold text-white leading-snug">
          {data.subtitle}
        </h3>
        <p className="relative z-10 mt-0.5 mb-4 text-xs font-semibold text-slate-300">
          {data.title === 'UNLOCKED!' ? 'Added to your collection' : data.title}
        </p>

        <button
          type="button"
          onClick={() => {
            soundFx.playUiClick();
            onClose();
          }}
          className="relative z-10 w-full py-2.5 px-5 rounded-xl bg-amber-400 hover:bg-amber-300 active:translate-y-[1px] text-slate-950 font-extrabold text-sm tracking-wide transition cursor-pointer"
        >
          Continue
        </button>
      </div>
    </div>
  );
};
