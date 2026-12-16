import React, { useId } from 'react';
import type { RevealCharacterDef } from '../game/characterReveal';

interface CharacterSilhouettePreviewProps {
  character: RevealCharacterDef;
  revealPercent: number;
  owned: boolean;
  sizeClass?: string;
}

/**
 * Renders a crisp character preview that displays 100% full true colors when owned,
 * or transitions vertically from pure blackout silhouette (#11141a) into true colors
 * at `revealPercent` (0%..100%) for the next unlockable character.
 */
export const CharacterSilhouettePreview: React.FC<CharacterSilhouettePreviewProps> = ({
  character,
  revealPercent,
  owned,
  sizeClass = 'w-12 h-12',
}) => {
  const uid = useId().replace(/:/g, '_');
  const clipId = `char_reveal_${uid}`;
  const effectivePct = owned ? 100 : Math.max(0, Math.min(100, revealPercent));
  const revealY = 64 - (64 * effectivePct) / 100;

  const renderShape = (fill: string, showDetails: boolean) => {
    if (character.meshKind === 'volt') {
      return (
        <g>
          {/* Pointed ears */}
          <polygon points="16,22 10,5 24,14" fill={fill} />
          <polygon points="48,22 54,5 40,14" fill={fill} />
          {showDetails && (
            <>
              <polygon points="13,13 10,5 18,10" fill="#11141a" />
              <polygon points="51,13 54,5 46,10" fill="#11141a" />
            </>
          )}
          {/* Lightning-bolt tail */}
          <polygon points="48,38 59,28 54,28 60,17 47,30 52,30" fill={fill} />
          {/* Rounded Volt body */}
          <rect x="14" y="18" width="36" height="36" rx="10" fill={fill} />
          {showDetails && (
            <>
              <circle cx="24" cy="34" r="2.6" fill="#0f172a" />
              <circle cx="40" cy="34" r="2.6" fill="#0f172a" />
              <circle cx="21" cy="41" r="3.4" fill="#ef4444" />
              <circle cx="43" cy="41" r="3.4" fill="#ef4444" />
              <path
                d="M28 40 Q32 44 36 40"
                fill="none"
                stroke="#0f172a"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </>
          )}
        </g>
      );
    }

    if (character.meshKind === 'puck') {
      return (
        <g>
          <ellipse cx="32" cy="44" rx="19" ry="9" fill={fill} opacity={showDetails ? 0.85 : 1} />
          <rect x="13" y="22" width="38" height="22" fill={fill} />
          <ellipse cx="32" cy="22" rx="19" ry="9" fill={fill} />
          {showDetails && (
            <>
              <circle cx="25" cy="34" r="2.6" fill="#0f172a" />
              <circle cx="39" cy="34" r="2.6" fill="#0f172a" />
              <path
                d="M27 40 Q32 43 37 40"
                fill="none"
                stroke="#0f172a"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </>
          )}
        </g>
      );
    }

    if (character.meshKind === 'prism') {
      return (
        <g>
          <polygon points="32,8 53,20 53,44 32,56 11,44 11,20" fill={fill} />
          {showDetails && (
            <>
              <circle cx="25" cy="31" r="2.6" fill="#0f172a" />
              <circle cx="39" cy="31" r="2.6" fill="#0f172a" />
              <path
                d="M27 39 Q32 42 37 39"
                fill="none"
                stroke="#0f172a"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
            </>
          )}
        </g>
      );
    }

    if (character.meshKind === 'yeti') {
      return (
        <g>
          {/* Curved ice horns */}
          <path
            d="M21 18 Q13 10 17 5 Q22 10 25 16 Z"
            fill={showDetails ? '#7DD3FC' : fill}
          />
          <path
            d="M43 18 Q51 10 47 5 Q42 10 39 16 Z"
            fill={showDetails ? '#7DD3FC' : fill}
          />
          {/* Side ears */}
          <ellipse cx="13" cy="24" rx="4.5" ry="4" fill={fill} />
          <ellipse cx="51" cy="24" rx="4.5" ry="4" fill={fill} />
          {/* Stubby arms & sturdy feet */}
          <ellipse cx="11" cy="37" rx="4.5" ry="6" transform="rotate(16 11 37)" fill={showDetails ? '#E0F2FE' : fill} />
          <ellipse cx="53" cy="37" rx="4.5" ry="6" transform="rotate(-16 53 37)" fill={showDetails ? '#E0F2FE' : fill} />
          <ellipse cx="24" cy="54" rx="5.5" ry="3.5" fill={showDetails ? '#BAE6FD' : fill} />
          <ellipse cx="40" cy="54" rx="5.5" ry="3.5" fill={showDetails ? '#BAE6FD' : fill} />
          {/* Fluffy Yeti body */}
          <rect x="14" y="14" width="36" height="38" rx="14" fill={fill} />
          {showDetails && (
            <>
              {/* Soft icy face mask */}
              <rect x="19" y="21" width="26" height="19" rx="9" fill="#93C5FD" />
              {/* Rosy-blue cheeks */}
              <circle cx="22.5" cy="33.5" r="2.6" fill="#60A5FA" opacity="0.7" />
              <circle cx="41.5" cy="33.5" r="2.6" fill="#60A5FA" opacity="0.7" />
              {/* Glossy eyes with white catchlights */}
              <circle cx="26" cy="28.5" r="2.7" fill="#0F172A" />
              <circle cx="38" cy="28.5" r="2.7" fill="#0F172A" />
              <circle cx="27" cy="27.5" r="1" fill="#FFFFFF" />
              <circle cx="39" cy="27.5" r="1" fill="#FFFFFF" />
              {/* Wide grin with two tiny upward fangs */}
              <path
                d="M26 35.5 Q32 39.5 38 35.5"
                fill="none"
                stroke="#0F172A"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <polygon points="27.5,36.2 29.2,33 30.8,36.5" fill="#FFFFFF" />
              <polygon points="36.5,36.2 34.8,33 33.2,36.5" fill="#FFFFFF" />
            </>
          )}
        </g>
      );
    }

    if (character.meshKind === 'camel') {
      return (
        <g>
          {/* Four sturdy legs & darker hooves */}
          <rect x="17" y="42" width="6.5" height="12" rx="3" fill={fill} />
          <rect x="40.5" y="42" width="6.5" height="12" rx="3" fill={fill} />
          <rect x="17" y="50" width="6.5" height="4.5" rx="2" fill={showDetails ? '#5C4033' : fill} />
          <rect x="40.5" y="50" width="6.5" height="4.5" rx="2" fill={showDetails ? '#5C4033' : fill} />
          {/* Twin camel humps behind head */}
          <ellipse cx="26" cy="20" rx="7.5" ry="7.5" fill={showDetails ? '#C68B49' : fill} />
          <ellipse cx="38" cy="20" rx="7.5" ry="7.5" fill={showDetails ? '#C68B49' : fill} />
          {/* Woven terracotta desert saddle blanket */}
          <rect x="18" y="21" width="28" height="14" rx="5" fill={showDetails ? '#C2410C' : fill} />
          {showDetails && (
            <>
              <rect x="19" y="30" width="26" height="3" rx="1" fill="#0D9488" />
              <polygon points="32,23 36,27 32,31 28,27" fill="#F59E0B" />
            </>
          )}
          {/* Rounded camel body & raised expressive head */}
          <rect x="14" y="25" width="36" height="20" rx="9.5" fill={fill} />
          {/* Small side ears */}
          <ellipse cx="20" cy="14" rx="3.2" ry="2.4" fill={fill} />
          <ellipse cx="44" cy="14" rx="3.2" ry="2.4" fill={fill} />
          {/* Curly forehead fur tuft */}
          <circle cx="32" cy="11" r="4.2" fill={showDetails ? '#C68B49' : fill} />
          {/* Rounded head */}
          <rect x="20" y="12" width="24" height="22" rx="10" fill={fill} />
          {showDetails && (
            <>
              {/* Soft tapered tan snout */}
              <ellipse cx="32" cy="28" rx="8" ry="5.5" fill="#E6B87D" />
              {/* Rosy cheeks */}
              <circle cx="24" cy="26.5" r="2.2" fill="#FB7185" opacity="0.55" />
              <circle cx="40" cy="26.5" r="2.2" fill="#FB7185" opacity="0.55" />
              {/* Glossy eyes + catchlights */}
              <circle cx="26.5" cy="21" r="2.7" fill="#0F172A" />
              <circle cx="37.5" cy="21" r="2.7" fill="#0F172A" />
              <circle cx="27.3" cy="20" r="0.95" fill="#FFFFFF" />
              <circle cx="38.3" cy="20" r="0.95" fill="#FFFFFF" />
              {/* Friendly smile */}
              <path
                d="M28 29 Q32 32.5 36 29"
                fill="none"
                stroke="#5C4033"
                strokeWidth="1.9"
                strokeLinecap="round"
              />
            </>
          )}
        </g>
      );
    }

    if (character.meshKind === 'gem') {
      return (
        <g>
          <polygon points="32,7 54,32 32,57 10,32" fill={fill} />
          {showDetails && (
            <>
              <circle cx="26" cy="31" r="2.4" fill="#0f172a" />
              <circle cx="38" cy="31" r="2.4" fill="#0f172a" />
              <path
                d="M28 38 L32 41 L36 38"
                fill="none"
                stroke="#0f172a"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </>
          )}
        </g>
      );
    }

    // Default rounded cube
    return (
      <g>
        <rect x="13" y="13" width="38" height="38" rx="9" fill={fill} />
        {showDetails && (
          <>
            <circle cx="25" cy="30" r="2.8" fill="#0f172a" />
            <circle cx="39" cy="30" r="2.8" fill="#0f172a" />
            <path
              d="M26 39 Q32 44 38 39"
              fill="none"
              stroke="#0f172a"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
          </>
        )}
      </g>
    );
  };

  return (
    <div
      className={`relative ${sizeClass} rounded-xl overflow-hidden shrink-0 border border-white/15 bg-slate-950/90 flex items-center justify-center`}
      title={owned ? `${character.name} (Owned)` : `${character.name}: ${effectivePct}% Revealed`}
    >
      <svg viewBox="0 0 64 64" className="w-full h-full p-1">
        <defs>
          <clipPath id={clipId}>
            <rect x="0" y={revealY} width="64" height={64 - revealY} />
          </clipPath>
        </defs>

        {/* Unrevealed dark silhouette layer */}
        {effectivePct < 100 && renderShape('#11141a', false)}

        {/* Revealed true-color layer clipped proportionally to effectivePct */}
        {effectivePct > 0 && <g clipPath={`url(#${clipId})`}>{renderShape(character.trueColor, true)}</g>}

        {/* Glowing reveal threshold line while in progress */}
        {effectivePct > 0 && effectivePct < 100 && (
          <line
            x1="4"
            y1={revealY}
            x2="60"
            y2={revealY}
            stroke="#38bdf8"
            strokeWidth="2"
          />
        )}
      </svg>
    </div>
  );
};
