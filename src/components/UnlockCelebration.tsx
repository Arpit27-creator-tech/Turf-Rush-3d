import React, { useEffect, useMemo } from 'react';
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

const PARTICLE_COLORS = [
  '#FACC15',
  '#38BDF8',
  '#22C55E',
  '#F43F5E',
  '#A855F7',
  '#FB923C',
];

export const UnlockCelebration: React.FC<UnlockCelebrationProps> = ({ data, onClose }) => {
  const particles = useMemo(
    () =>
      Array.from({ length: 24 }, (_, idx) => {
        const angle = (idx / 24) * Math.PI * 2 + (idx % 3) * 0.12;
        const dist = 85 + (idx % 4) * 26;
        return {
          id: idx,
          tx: `${Math.round(Math.cos(angle) * dist)}px`,
          ty: `${Math.round(Math.sin(angle) * dist)}px`,
          color: PARTICLE_COLORS[idx % PARTICLE_COLORS.length],
          size: idx % 2 === 0 ? 9 : 7,
          delay: `${(idx % 4) * 25}ms`,
        };
      }),
    []
  );

  useEffect(() => {
    soundFx.unlock();
    soundFx.playVictoryFanfare();

    const timer = window.setTimeout(() => {
      onClose();
    }, 3800);
    return () => window.clearTimeout(timer);
  }, [onClose]);

  const badgeIcon =
    data.icon ?? (data.kind === 'hero' ? '⚡' : data.kind === 'coins' ? '🪙' : '✨');

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={data.title}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-xs rounded-3xl bg-slate-900/95 border-2 border-amber-400/50 p-6 text-center text-white shadow-[0_0_50px_rgba(250,204,21,0.28)] animate-pop-in overflow-visible"
      >
        {/* 24 Radial CSS Confetti / Spark Particles */}
        <div className="pointer-events-none absolute left-1/2 top-14 z-0">
          {particles.map((p) => (
            <span
              key={p.id}
              className="absolute left-0 top-0 rounded-xs animate-particle-burst"
              style={
                {
                  width: p.size,
                  height: p.size,
                  backgroundColor: p.color,
                  animationDelay: p.delay,
                  '--tx': p.tx,
                  '--ty': p.ty,
                } as React.CSSProperties
              }
            />
          ))}
        </div>

        {/* Bouncing Glowing Circular Badge */}
        <div className="relative z-10 mx-auto mb-3.5 w-20 h-20 rounded-full bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 border-4 border-white/80 shadow-[0_0_28px_rgba(250,204,21,0.7)] flex items-center justify-center text-4xl animate-bounce">
          <span aria-hidden="true">{badgeIcon}</span>
        </div>

        <h3 className="relative z-10 font-display text-2xl font-bold uppercase tracking-wide text-amber-300 drop-shadow-sm">
          {data.title}
        </h3>
        <p className="relative z-10 mt-1 mb-5 text-sm font-extrabold text-slate-100">
          {data.subtitle}
        </p>

        <button
          type="button"
          onClick={() => {
            soundFx.playUiClick();
            onClose();
          }}
          className="relative z-10 w-full py-2.5 px-5 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-500 hover:brightness-110 active:translate-y-[2px] text-white font-display font-bold text-base tracking-wide shadow-[0_4px_0_#047857] active:shadow-none transition cursor-pointer"
        >
          Awesome!
        </button>
      </div>
    </div>
  );
};
