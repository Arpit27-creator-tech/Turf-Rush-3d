import React, { useEffect, useId, useRef } from 'react';
import { subscribeLiveHudTimers } from '../utils/liveHudBridge';

export type MedallionVariant = 'dash' | 'shock' | 'veil' | 'sandstorm';

interface ArcadeActionMedallionProps {
  variant: MedallionVariant;
  label: string;
  keycap: string;
  ariaLabel: string;
  ready: boolean;
  active: boolean;
  /** 0..100 fill percent (recharges 0->100, drains 100->0 while active, 100 when ready) */
  progressPct: number;
  /** Numeric seconds shown centered over dimmed icon while recharging (or active countdown if desired) */
  remainingSeconds: number;
  pressed: boolean;
  showKeycap: boolean;
  onTrigger: () => void;
}

const RING_RADIUS = 32.5;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const THEME: Record<
  MedallionVariant,
  {
    primary: string;
    secondary: string;
    borderReady: string;
    borderCooldown: string;
    glowReady: string;
    glowActive: string;
    keycapAccent: string;
    microColor: string;
  }
> = {
  dash: {
    primary: '#FACC15',
    secondary: '#F59E0B',
    borderReady: 'rgba(250, 204, 21, 0.92)',
    borderCooldown: 'rgba(245, 158, 11, 0.28)',
    glowReady: '0 0 18px rgba(250, 204, 21, 0.42), 0 0 6px rgba(245, 158, 11, 0.5)',
    glowActive: '0 0 24px rgba(250, 204, 21, 0.72), 0 0 10px rgba(255, 255, 255, 0.4)',
    keycapAccent: '#FDE047',
    microColor: '#FEF08A',
  },
  shock: {
    primary: '#38BDF8',
    secondary: '#FACC15',
    borderReady: 'rgba(56, 189, 248, 0.95)',
    borderCooldown: 'rgba(56, 189, 248, 0.28)',
    glowReady: '0 0 18px rgba(56, 189, 248, 0.48), 0 0 8px rgba(250, 204, 21, 0.35)',
    glowActive: '0 0 24px rgba(56, 189, 248, 0.75)',
    keycapAccent: '#7DD3FC',
    microColor: '#BAE6FD',
  },
  veil: {
    primary: '#7DD3FC',
    secondary: '#0284C7',
    borderReady: 'rgba(125, 211, 252, 0.95)',
    borderCooldown: 'rgba(56, 189, 248, 0.26)',
    glowReady: '0 0 18px rgba(125, 211, 252, 0.48), 0 0 8px rgba(2, 132, 199, 0.45)',
    glowActive: '0 0 26px rgba(224, 242, 254, 0.75), 0 0 12px rgba(56, 189, 248, 0.6)',
    keycapAccent: '#BAE6FD',
    microColor: '#E0F2FE',
  },
  sandstorm: {
    primary: '#F59E0B',
    secondary: '#EA580C',
    borderReady: 'rgba(245, 158, 11, 0.95)',
    borderCooldown: 'rgba(234, 88, 12, 0.28)',
    glowReady: '0 0 18px rgba(245, 158, 11, 0.48), 0 0 8px rgba(234, 88, 12, 0.42)',
    glowActive: '0 0 26px rgba(253, 230, 138, 0.78), 0 0 12px rgba(234, 88, 12, 0.6)',
    keycapAccent: '#FDE68A',
    microColor: '#FEF3C7',
  },
};

const DashEmblem: React.FC<{ dim: boolean }> = ({ dim }) => (
  <svg
    viewBox="0 0 36 36"
    className={`w-8 h-8 arcade-medallion-emblem transition-all duration-150 ${dim ? 'opacity-30 scale-95' : 'opacity-100 scale-100'}`}
    aria-hidden="true"
  >
    {/* Speed motion lines */}
    <path
      d="M4 13h7M2 19h8M5 25h6"
      stroke="#FDE047"
      strokeWidth="2.4"
      strokeLinecap="round"
      opacity="0.85"
    />
    {/* Bold sprint lightning bolt */}
    <path
      d="M21 5L11.5 19.5h7.2L15.8 31l11.7-15.2h-7.4L21 5z"
      fill="url(#dashBoltGrad)"
      stroke="#FEF9C3"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <defs>
      <linearGradient id="dashBoltGrad" x1="12" y1="5" x2="26" y2="31" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FEF08A" />
        <stop offset="55%" stopColor="#FACC15" />
        <stop offset="100%" stopColor="#F59E0B" />
      </linearGradient>
    </defs>
  </svg>
);

const ShockEmblem: React.FC<{ dim: boolean }> = ({ dim }) => (
  <svg
    viewBox="0 0 36 36"
    className={`w-8 h-8 arcade-medallion-emblem transition-all duration-150 ${dim ? 'opacity-30 scale-95' : 'opacity-100 scale-100'}`}
    aria-hidden="true"
  >
    {/* Outer crackling spark arcs */}
    <path
      d="M7 11l3 2.5M29 10l-3.2 2.5M6.5 23.5l3.5-1.2M29.5 24l-3.5-1.2"
      stroke="#38BDF8"
      strokeWidth="2.1"
      strokeLinecap="round"
    />
    {/* Dual-tone thunderbolt */}
    <path
      d="M20.5 4.5L10 19h7.5l-2.5 12.5L27 16h-7.6L20.5 4.5z"
      fill="url(#shockBoltGrad)"
      stroke="#E0F2FE"
      strokeWidth="1.15"
      strokeLinejoin="round"
    />
    <defs>
      <linearGradient id="shockBoltGrad" x1="11" y1="5" x2="26" y2="31" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FDE047" />
        <stop offset="55%" stopColor="#38BDF8" />
        <stop offset="100%" stopColor="#0284C7" />
      </linearGradient>
    </defs>
  </svg>
);

const VeilIceShieldEmblem: React.FC<{ dim: boolean }> = ({ dim }) => (
  <svg
    viewBox="0 0 36 36"
    className={`w-8 h-8 arcade-medallion-emblem transition-all duration-150 ${dim ? 'opacity-30 scale-95' : 'opacity-100 scale-100'}`}
    aria-hidden="true"
  >
    {/* Shield Silhouette */}
    <path
      d="M18 4.5L7.5 8.8v8.4c0 6.8 4.5 12.2 10.5 14.3 6-2.1 10.5-7.5 10.5-14.3V8.8L18 4.5z"
      fill="url(#veilShieldGrad)"
      stroke="#E0F2FE"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    {/* Crystalline Ice Star inside shield */}
    <path
      d="M18 10.5v13M12.4 13.8l11.2 6.4M23.6 13.8l-11.2 6.4"
      stroke="#0F172A"
      strokeOpacity="0.45"
      strokeWidth="2.8"
      strokeLinecap="round"
    />
    <path
      d="M18 10.5v13M12.4 13.8l11.2 6.4M23.6 13.8l-11.2 6.4"
      stroke="#FFFFFF"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
    <defs>
      <linearGradient id="veilShieldGrad" x1="8" y1="5" x2="28" y2="31" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#E0F2FE" />
        <stop offset="50%" stopColor="#7DD3FC" />
        <stop offset="100%" stopColor="#0284C7" />
      </linearGradient>
    </defs>
  </svg>
);

const SandstormEmblem: React.FC<{ dim: boolean }> = ({ dim }) => (
  <svg
    viewBox="0 0 36 36"
    className={`w-8 h-8 arcade-medallion-emblem transition-all duration-150 ${dim ? 'opacity-30 scale-95' : 'opacity-100 scale-100'}`}
    aria-hidden="true"
  >
    {/* Swirling desert storm funnel ribbons */}
    <path
      d="M5 11.5c5.5-2.6 14.5-2.6 22 0 3.2 1.1 3.8 4.4-.5 5.2-6 1.1-13 .2-17 1.8"
      fill="none"
      stroke="url(#sandSwirlGrad)"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
    <path
      d="M8.5 18.5c5 1.4 13.5 1.8 18.5-.4 2.4-1.1 2.2-3.4-.8-3.8"
      fill="none"
      stroke="#FEF3C7"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path
      d="M11 23.8c4.5 1.6 11 1.6 14.2-.2 2-1.1 1.4-2.8-1-3.1"
      fill="none"
      stroke="#F59E0B"
      strokeWidth="2.8"
      strokeLinecap="round"
    />
    <path
      d="M14.5 29c2.5 1 6 1 7.8-.2"
      fill="none"
      stroke="#EA580C"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    {/* Flying sand spark motes */}
    <circle cx="8" cy="25" r="1.4" fill="#FDE68A" />
    <circle cx="29" cy="14" r="1.4" fill="#FEF3C7" />
    <circle cx="26" cy="27" r="1.1" fill="#F59E0B" />
    <defs>
      <linearGradient id="sandSwirlGrad" x1="5" y1="10" x2="29" y2="26" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FEF3C7" />
        <stop offset="55%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#EA580C" />
      </linearGradient>
    </defs>
  </svg>
);

export const ArcadeActionMedallion: React.FC<ArcadeActionMedallionProps> = ({
  variant,
  label,
  keycap,
  ariaLabel,
  ready,
  active,
  progressPct,
  remainingSeconds,
  pressed,
  showKeycap,
  onTrigger,
}) => {
  const gradId = useId().replace(/:/g, '');
  const flashRef = useRef<HTMLSpanElement | null>(null);
  const wasReadyRef = useRef<boolean>(ready);

  useEffect(() => {
    // One-shot peripheral ring flash when transitioning from recharging -> ready
    if (!wasReadyRef.current && ready && flashRef.current) {
      flashRef.current.animate(
        [
          { transform: 'scale(0.92)', opacity: 0.95 },
          { transform: 'scale(1.42)', opacity: 0 },
        ],
        { duration: 500, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
    }
    wasReadyRef.current = ready;
  }, [ready]);

  const theme = THEME[variant];
  const recharging = !ready && !active;
  const clampedFrac = Math.max(0, Math.min(1, progressPct / 100));
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - clampedFrac);

  const ringCircleRef = useRef<SVGCircleElement | null>(null);
  const countdownTextRef = useRef<HTMLSpanElement | null>(null);
  const microLabelRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    let lastCountdownText = '';
    let lastMicroText = '';
    let lastOffsetFixed = '';

    return subscribeLiveHudTimers((snap) => {
      let pct = 100;
      let rem = 0;
      let isActive = false;
      if (variant === 'dash') {
        pct = snap.dashProgressPct;
        isActive = snap.dashActiveSec > 0;
        rem = isActive ? snap.dashActiveSec : snap.dashCooldownSec;
      } else if (variant === 'shock') {
        pct = snap.shockProgressPct;
        rem = snap.shockCooldownSec;
      } else if (variant === 'veil') {
        pct = snap.veilProgressPct;
        isActive = snap.veilSec > 0;
        rem = isActive ? snap.veilSec : snap.veilCooldownSec;
      } else {
        pct = snap.sandstormProgressPct;
        isActive = snap.sandstormSec > 0;
        rem = isActive ? snap.sandstormSec : snap.sandstormCooldownSec;
      }

      const frac = Math.max(0, Math.min(1, pct / 100));
      const offsetStr = (RING_CIRCUMFERENCE * (1 - frac)).toFixed(2);
      if (ringCircleRef.current && offsetStr !== lastOffsetFixed) {
        lastOffsetFixed = offsetStr;
        ringCircleRef.current.style.strokeDashoffset = offsetStr;
      }

      if (countdownTextRef.current) {
        const nextText = rem.toFixed(1);
        if (nextText !== lastCountdownText) {
          lastCountdownText = nextText;
          countdownTextRef.current.textContent = nextText;
        }
      }

      if (microLabelRef.current) {
        const nextMicro = isActive ? `${rem.toFixed(1)}s` : label;
        if (nextMicro !== lastMicroText) {
          lastMicroText = nextMicro;
          microLabelRef.current.textContent = nextMicro;
        }
      }
    });
  }, [variant, label]);

  const borderColor = active || ready ? theme.borderReady : theme.borderCooldown;
  const bevelShadow = pressed
    ? '0 2px 0 rgba(2, 6, 23, 0.88)'
    : '0 5px 0 rgba(2, 6, 23, 0.78)';
  const auraShadow = active
    ? `${bevelShadow}, ${theme.glowActive}`
    : ready
      ? `${bevelShadow}, ${theme.glowReady}`
      : `${bevelShadow}, 0 8px 18px rgba(2, 6, 23, 0.45)`;

  return (
    <div className="relative flex flex-col items-center">
      {/* One-shot ready flash pulse ring */}
      <span
        ref={flashRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-full opacity-0"
        style={{
          border: `3px solid ${theme.primary}`,
          boxShadow: `0 0 18px ${theme.primary}`,
        }}
      />

      <button
        type="button"
        onClick={(e) => {
          e.currentTarget.blur();
          onTrigger();
        }}
        onPointerDown={(e) => e.stopPropagation()}
        disabled={!ready}
        aria-label={ariaLabel}
        className={`arcade-medallion flex items-center justify-center select-none ${
          ready ? 'cursor-pointer hover:brightness-110' : 'cursor-default'
        } ${pressed ? 'arcade-medallion-squish' : ''} ${active ? 'scale-[1.03]' : ''}`}
        style={{
          border: `2.5px solid ${borderColor}`,
          boxShadow: auraShadow,
        }}
      >
        {/* Radial SVG Cooldown / Active Progress Ring */}
        <svg
          viewBox="0 0 72 72"
          className="pointer-events-none absolute -inset-[2.5px] w-[calc(100%+5px)] h-[calc(100%+5px)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`ring-${gradId}`} x1="0" y1="0" x2="72" y2="72" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor={theme.primary} />
              <stop offset="100%" stopColor={theme.secondary} />
            </linearGradient>
          </defs>
          <circle
            ref={ringCircleRef}
            cx="36"
            cy="36"
            r={RING_RADIUS}
            fill="none"
            stroke="rgba(255, 255, 255, 0.1)"
            strokeWidth="3.2"
          />
          <circle
            ref={ringCircleRef}
            cx="36"
            cy="36"
            r={RING_RADIUS}
            fill="none"
            stroke={`url(#ring-${gradId})`}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={strokeDashoffset}
            transform="rotate(-90 36 36)"
            opacity={ready ? 0.96 : active ? 1 : 0.9}
          />
        </svg>

        {/* Center Emblem */}
        <div className="-mt-1.5 flex items-center justify-center">
          {variant === 'dash' ? (
            <DashEmblem dim={recharging} />
          ) : variant === 'shock' ? (
            <ShockEmblem dim={recharging} />
          ) : variant === 'veil' ? (
            <VeilIceShieldEmblem dim={recharging} />
          ) : (
            <SandstormEmblem dim={recharging} />
          )}
        </div>

        {/* Bold centered countdown during recharge (or active timer readout) */}
        {recharging && (
          <span
            ref={countdownTextRef}
            className="arcade-medallion-countdown font-tabular pointer-events-none absolute inset-0 flex items-center justify-center pb-1.5 text-[17px] font-black tracking-tight text-white drop-shadow-[0_2px_6px_rgba(2,6,23,0.95)]"
          >
            {remainingSeconds.toFixed(1)}
          </span>
        )}

        {/* Micro label nestled cleanly inside lower rim */}
        <span
          ref={microLabelRef}
          className={`arcade-medallion-label pointer-events-none absolute bottom-[5px] left-1/2 -translate-x-1/2 font-black uppercase drop-shadow-[0_1px_2px_rgba(2,6,23,0.9)] whitespace-nowrap ${
            label.length > 6 ? 'text-[7px] tracking-[0.04em]' : 'text-[8.5px] tracking-[0.12em]'
          }`}
          style={{
            color: recharging ? 'rgba(203, 213, 225, 0.72)' : theme.microColor,
          }}
        >
          {active ? `${remainingSeconds.toFixed(1)}s` : label}
        </span>

        {/* Floating Keyboard Keycap Chip (Desktop only, hidden on pointer:coarse / touch) */}
        {showKeycap && (
          <kbd
            className="arcade-keycap pointer-events-none absolute -bottom-2.5 left-1/2 -translate-x-1/2 px-2 py-[1px] rounded-md text-[9.5px] font-black tracking-wider leading-tight uppercase"
            style={{ color: theme.keycapAccent }}
          >
            {keycap}
          </kbd>
        )}
      </button>
    </div>
  );
};
