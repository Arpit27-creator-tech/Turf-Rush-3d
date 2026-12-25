import React, { useEffect, useState } from 'react';

const SESSION_KEY = 'turf_rush_last_tip_idx';

const LOADING_TIPS: readonly string[] = [
  'Close small loops quickly when rivals are nearby—greedy trails are easy targets!',
  'Press SPACE (or tap DASH) for an instant burst to snap back to your turf.',
  'Volt Spark’s SHOCK (E) blasts and stuns nearby rivals so you can cut their trails safely.',
  'Cross any rival’s exposed trail ribbon to eliminate them and steal bonus coins.',
  'Keep an eye on the bottom-left Minimap to spot undefended territory and incoming hunters.',
  'Chain loop captures within 6 seconds to build up to a 3× Loop Combo coin multiplier!',
  'On mobile, drag anywhere on the screen for smooth 360° steering—no fixed thumbstick needed.',
  'You get ~3 seconds of Spawn Grace at the start of every match to scout the coastline.',
  'In head-on cube crashes, the player with the larger territory survives!',
  'Check the World Conquest map daily for the 2× Coins Hot Country bonus.',
  'Beat a country’s bonus % target to earn Gold Stars on your World Conquest map.',
  'On desktop, both WASD and AZERTY (ZQSD) or Arrow keys steer smoothly in any direction.',
];

function pickNextTipIndex(excludeIndex: number): number {
  const len = LOADING_TIPS.length;
  if (len <= 1) return 0;
  let next = Math.floor(Math.random() * len);
  if (next === excludeIndex) {
    next = (next + 1 + Math.floor(Math.random() * (len - 1))) % len;
  }
  try {
    window.sessionStorage.setItem(SESSION_KEY, String(next));
  } catch {
    // Ignore storage errors in restricted WebViews
  }
  return next;
}

function getInitialTipIndex(): number {
  let prev = -1;
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (raw !== null) {
      const parsed = Number.parseInt(raw, 10);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed < LOADING_TIPS.length) {
        prev = parsed;
      }
    }
  } catch {
    // Ignore storage errors
  }
  return pickNextTipIndex(prev);
}

interface LoadingTipsProps {
  className?: string;
}

export const LoadingTips: React.FC<LoadingTipsProps> = ({ className = '' }) => {
  const [tipIndex, setTipIndex] = useState<number>(() => getInitialTipIndex());
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    let fadeTimer = 0;
    const interval = window.setInterval(() => {
      setVisible(false);
      fadeTimer = window.setTimeout(() => {
        setTipIndex((prev) => pickNextTipIndex(prev));
        setVisible(true);
      }, 200);
    }, 3500);

    return () => {
      window.clearInterval(interval);
      if (fadeTimer) window.clearTimeout(fadeTimer);
    };
  }, []);

  return (
    <div
      className={`w-full max-w-md rounded-2xl bg-slate-950/80 border border-white/10 px-4 py-2.5 text-center shadow-lg ${className}`}
    >
      <div
        className={`transition-opacity duration-200 ${
          visible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <span className="inline-block mr-2 px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/35 text-[10px] font-extrabold uppercase tracking-wider text-amber-300 align-middle">
          PRO TIP
        </span>
        <span className="text-xs sm:text-[13px] font-bold text-slate-100 align-middle">
          {LOADING_TIPS[tipIndex]}
        </span>
      </div>
    </div>
  );
};
