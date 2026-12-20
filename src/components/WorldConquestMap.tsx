import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Flag,
  Globe,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Star,
  Target,
  Users,
  X,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { getBiomeById } from '../game/biomes';
import { useCompactViewport } from '../hooks/useTouchDevice';
import type { PlayerInventoryState } from '../game/cosmetics';
import { getDailyHotCountry, isDailyHotCountryClaimedToday } from '../game/dailyHotCountry';
import {
  CONTINENT_VIEWPORTS,
  countConqueredCountries,
  getCountryByLevelNumber,
  getNextTargetCountry,
  isBonusCleared,
  TOTAL_CONQUEST_COUNTRIES,
  WORLD_COUNTRIES,
  type ContinentId,
  type CountryLevelDef,
  type DifficultyTier,
} from '../game/worldConquest';
import { BACKGROUND_LAND_PATH, PLAYABLE_COUNTRY_SHAPES } from '../game/worldMapData';

interface WorldConquestMapProps {
  inventory: PlayerInventoryState;
  selectedLevelNumber: number;
  onSelectLevel: (levelNumber: number) => void;
  onPlayLevel: (levelNumber: number) => void;
  onClose: () => void;
}

interface MapCamera {
  cx: number;
  cy: number;
  scale: number;
}

const MAP_WIDTH = 1000;
const MAP_HEIGHT = 470;
const MIN_SCALE = 1;
const MAX_SCALE = 5.2;

const DIFFICULTY_STYLES: Record<DifficultyTier, { bg: string; text: string; border: string }> = {
  Easy: {
    bg: 'bg-emerald-100',
    text: 'text-emerald-800',
    border: 'border-emerald-300',
  },
  Medium: {
    bg: 'bg-amber-100',
    text: 'text-amber-800',
    border: 'border-amber-300',
  },
  Hard: {
    bg: 'bg-orange-100',
    text: 'text-orange-800',
    border: 'border-orange-300',
  },
  Expert: {
    bg: 'bg-rose-100',
    text: 'text-rose-800',
    border: 'border-rose-300',
  },
};

function clampCamera(cam: MapCamera): MapCamera {
  const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, cam.scale));
  const halfW = MAP_WIDTH / (2 * scale);
  const halfH = MAP_HEIGHT / (2 * scale);
  const cx = Math.max(halfW, Math.min(MAP_WIDTH - halfW, cam.cx));
  const cy = Math.max(halfH, Math.min(MAP_HEIGHT - halfH, cam.cy));
  return { cx, cy, scale };
}

export const WorldConquestMap: React.FC<WorldConquestMapProps> = ({
  inventory,
  selectedLevelNumber,
  onSelectLevel,
  onPlayLevel,
  onClose,
}) => {
  const clearedCountries = inventory.clearedCountries;
  const conqueredCount = useMemo(
    () => countConqueredCountries(clearedCountries),
    [clearedCountries]
  );
  const nextTargetCountry = useMemo(
    () => getNextTargetCountry(clearedCountries),
    [clearedCountries]
  );
  const dailyHotCountry = useMemo(() => getDailyHotCountry(), []);
  const dailyHotClaimed = isDailyHotCountryClaimedToday();
  const dailyHotAvailable = !dailyHotClaimed;

  const initialSelected = useMemo(() => {
    const byLvl = getCountryByLevelNumber(selectedLevelNumber);
    return byLvl ?? nextTargetCountry;
  }, [selectedLevelNumber, nextTargetCountry]);

  const [selectedCountry, setSelectedCountry] = useState<CountryLevelDef>(initialSelected);
  const [previewOpen, setPreviewOpen] = useState<boolean>(true);
  const [activeContinent, setActiveContinent] = useState<ContinentId>('All');
  const [hoveredCountryId, setHoveredCountryId] = useState<string | null>(null);
  const isCompactModal = useCompactViewport(768, 560);

  const [camera, setCamera] = useState<MapCamera>({ cx: 500, cy: 235, scale: 1 });
  const cameraRef = useRef<MapCamera>({ cx: 500, cy: 235, scale: 1 });

  const updateCamera = useCallback((next: MapCamera) => {
    const clamped = clampCamera(next);
    cameraRef.current = clamped;
    setCamera(clamped);
  }, []);

  const animFrameRef = useRef<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    startCx: number;
    startCy: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    startCx: 500,
    startCy: 235,
    moved: false,
  });

  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartScaleRef = useRef<number>(1);

  const stopCameraAnim = useCallback(() => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
  }, []);

  useEffect(() => () => stopCameraAnim(), [stopCameraAnim]);

  const animateCameraTo = useCallback(
    (target: MapCamera) => {
      stopCameraAnim();
      const clampedTarget = clampCamera(target);
      const start = { ...cameraRef.current };
      const startTime = performance.now();
      const duration = 320;

      const step = (now: number) => {
        const rawT = Math.min(1, (now - startTime) / duration);
        const ease = 1 - Math.pow(1 - rawT, 3);
        const next = clampCamera({
          cx: start.cx + (clampedTarget.cx - start.cx) * ease,
          cy: start.cy + (clampedTarget.cy - start.cy) * ease,
          scale: start.scale + (clampedTarget.scale - start.scale) * ease,
        });
        updateCamera(next);
        if (rawT < 1) {
          animFrameRef.current = requestAnimationFrame(step);
        } else {
          animFrameRef.current = null;
        }
      };

      animFrameRef.current = requestAnimationFrame(step);
    },
    [stopCameraAnim, updateCamera]
  );

  const handleContinentSelect = (continentId: ContinentId) => {
    soundEngine.playUiClick();
    setActiveContinent(continentId);
    const vp = CONTINENT_VIEWPORTS.find((v) => v.id === continentId) ?? CONTINENT_VIEWPORTS[0];
    animateCameraTo({ cx: vp.centerX, cy: vp.centerY, scale: vp.scale });
  };

  const handleZoomBy = (factor: number) => {
    soundEngine.playUiClick();
    const cur = cameraRef.current;
    animateCameraTo({ cx: cur.cx, cy: cur.cy, scale: cur.scale * factor });
  };

  const handleResetZoom = () => {
    soundEngine.playUiClick();
    setActiveContinent('All');
    animateCameraTo({ cx: 500, cy: 235, scale: 1 });
  };

  const handleCountryClick = (country: CountryLevelDef) => {
    if (dragRef.current.moved) return;
    soundEngine.playUiClick();
    setSelectedCountry(country);
    setPreviewOpen(true);
    onSelectLevel(country.levelNumber);
  };

  const handleJumpToNextTarget = () => {
    soundEngine.playUiClick();
    setSelectedCountry(nextTargetCountry);
    setPreviewOpen(true);
    onSelectLevel(nextTargetCountry.levelNumber);
    const shape = PLAYABLE_COUNTRY_SHAPES[nextTargetCountry.isoNumeric];
    if (shape) {
      setActiveContinent('All');
      animateCameraTo({
        cx: shape.cx,
        cy: shape.cy,
        scale: Math.max(cameraRef.current.scale, 2.2),
      });
    }
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    stopCameraAnim();
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2) {
      const pts = [...activePointersRef.current.values()];
      pinchStartDistRef.current = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStartScaleRef.current = cameraRef.current.scale;
      dragRef.current.active = false;
      return;
    }

    if (activePointersRef.current.size === 1) {
      dragRef.current = {
        active: true,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startCx: cameraRef.current.cx,
        startCy: cameraRef.current.cy,
        moved: false,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2 && pinchStartDistRef.current) {
      const pts = [...activePointersRef.current.values()];
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const ratio = dist / pinchStartDistRef.current;
      dragRef.current.moved = true;
      updateCamera({
        cx: cameraRef.current.cx,
        cy: cameraRef.current.cy,
        scale: pinchStartScaleRef.current * ratio,
      });
      return;
    }

    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    const dxPx = e.clientX - dragRef.current.startX;
    const dyPx = e.clientY - dragRef.current.startY;
    if (!dragRef.current.moved && Math.hypot(dxPx, dyPx) > 6) {
      dragRef.current.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }

    if (dragRef.current.moved && svgRef.current) {
      const rect = svgRef.current.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const viewW = MAP_WIDTH / cameraRef.current.scale;
        const viewH = MAP_HEIGHT / cameraRef.current.scale;
        const scalePerPx = Math.max(viewW / rect.width, viewH / rect.height);
        updateCamera({
          cx: dragRef.current.startCx - dxPx * scalePerPx,
          cy: dragRef.current.startCy - dyPx * scalePerPx,
          scale: cameraRef.current.scale,
        });
      }
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<SVGSVGElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchStartDistRef.current = null;
    }
    if (dragRef.current.pointerId === e.pointerId) {
      dragRef.current.active = false;
      window.setTimeout(() => {
        dragRef.current.moved = false;
      }, 0);
    }
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    stopCameraAnim();
    const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
    const rect = e.currentTarget.getBoundingClientRect();
    const cur = cameraRef.current;
    const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, cur.scale * factor));
    if (rect.width <= 0 || rect.height <= 0) return;

    // Zoom slightly toward cursor position
    const normX = (e.clientX - rect.left) / rect.width - 0.5;
    const normY = (e.clientY - rect.top) / rect.height - 0.5;
    const curViewW = MAP_WIDTH / cur.scale;
    const curViewH = MAP_HEIGHT / cur.scale;
    const nextViewW = MAP_WIDTH / nextScale;
    const nextViewH = MAP_HEIGHT / nextScale;

    const cursorMapX = cur.cx + normX * curViewW;
    const cursorMapY = cur.cy + normY * curViewH;
    updateCamera({
      cx: cursorMapX - normX * nextViewW,
      cy: cursorMapY - normY * nextViewH,
      scale: nextScale,
    });
  };

  const viewBoxW = MAP_WIDTH / camera.scale;
  const viewBoxH = MAP_HEIGHT / camera.scale;
  const viewBoxX = camera.cx - viewBoxW / 2;
  const viewBoxY = camera.cy - viewBoxH / 2;
  const viewBoxString = `${viewBoxX.toFixed(1)} ${viewBoxY.toFixed(1)} ${viewBoxW.toFixed(1)} ${viewBoxH.toFixed(1)}`;

  // Keep pins & rings visually comfortable regardless of zoom
  const pinScale = 1 / Math.pow(camera.scale, 0.55);

  const selectedRecord = clearedCountries[selectedCountry.id];
  const selectedBiome = getBiomeById(selectedCountry.biomeId);
  const selectedBonusCleared = isBonusCleared(selectedCountry, selectedRecord);
  const selectedIsNextTarget = selectedCountry.id === nextTargetCountry.id;
  const diffStyle = DIFFICULTY_STYLES[selectedCountry.difficulty];

  const bonusCount = useMemo(
    () =>
      WORLD_COUNTRIES.filter((c) => isBonusCleared(c, clearedCountries[c.id])).length,
    [clearedCountries]
  );

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center world-conquest-backdrop bg-slate-900/45 backdrop-blur-xs">
      <div className="world-conquest-modal bg-[#F8FAFC] text-slate-900 border-2 border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Top Header */}
        <div
          className={`border-b-2 border-slate-200 bg-white flex items-center justify-between gap-2 shrink-0 ${
            isCompactModal ? 'px-3 py-2' : 'px-4 sm:px-6 py-3 sm:py-3.5 flex-wrap gap-2.5'
          }`}
        >
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div
              className={`rounded-2xl bg-gradient-to-br from-sky-400 to-emerald-500 border-2 border-sky-300 flex items-center justify-center shadow-sm shrink-0 ${
                isCompactModal ? 'w-8 h-8 rounded-xl' : 'w-10 h-10'
              }`}
            >
              <Globe className={isCompactModal ? 'w-4 h-4 text-white' : 'w-5 h-5 text-white'} />
            </div>
            <div className="min-w-0">
              <h2
                className={`font-display font-bold tracking-tight text-slate-900 leading-tight truncate ${
                  isCompactModal ? 'text-base' : 'text-xl sm:text-2xl'
                }`}
              >
                WORLD CONQUEST
              </h2>
              {!isCompactModal && (
                <p className="text-[11px] sm:text-xs font-bold text-slate-500 truncate">
                  Tap any country to deploy • Beat bonus % for gold star badges
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 ml-auto shrink-0">
            {/* Persistent Conquest Counter */}
            <div
              className={`rounded-xl bg-emerald-100 border-2 border-emerald-300 flex items-center gap-1.5 sm:gap-2 shadow-[0_2px_0_#A7F3D0] ${
                isCompactModal ? 'px-2.5 py-1' : 'px-3.5 py-1.5'
              }`}
            >
              <Flag className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span
                className={`font-extrabold font-tabular text-emerald-800 whitespace-nowrap ${
                  isCompactModal ? 'text-[11px]' : 'text-xs sm:text-sm'
                }`}
              >
                {conqueredCount} / {TOTAL_CONQUEST_COUNTRIES}
                {!isCompactModal && ' Countries Conquered'}
              </span>
              {bonusCount > 0 && (
                <span className="hidden sm:inline-flex items-center gap-0.5 pl-2 border-l-2 border-emerald-300 text-[11px] font-extrabold text-amber-700 font-tabular">
                  <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                  {bonusCount}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onClose();
              }}
              aria-label="Close World Conquest Map"
              className="w-10 h-10 rounded-xl bg-white hover:bg-slate-50 border-2 border-slate-300 shadow-[0_3px_0_#CBD5E1] active:translate-y-[2px] active:shadow-none flex items-center justify-center text-slate-700 cursor-pointer transition shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tactile Arcade Continent Tabs + Next Target Shortcut (single-row horizontal scroll) */}
        <div
          className={`bg-[#F8FAFC] flex flex-nowrap items-center justify-between gap-2 overflow-x-auto no-scrollbar shrink-0 ${
            isCompactModal ? 'px-3 py-1.5' : 'px-3 sm:px-6 py-2.5'
          }`}
        >
          <div className="flex flex-nowrap items-center gap-1.5 sm:gap-2 shrink-0">
            {CONTINENT_VIEWPORTS.map((vp) => {
              const active = activeContinent === vp.id;
              const regionCountries =
                vp.id === 'All'
                  ? WORLD_COUNTRIES
                  : WORLD_COUNTRIES.filter((c) => c.continent === vp.id);
              const regionCleared = regionCountries.filter(
                (c) => Boolean(clearedCountries[c.id])
              ).length;

              return (
                <button
                  key={vp.id}
                  type="button"
                  onClick={() => handleContinentSelect(vp.id)}
                  className={`rounded-xl border-2 text-xs font-extrabold whitespace-nowrap flex items-center gap-1.5 active:translate-y-[2px] active:shadow-none transition cursor-pointer ${
                    isCompactModal ? 'px-2.5 py-1' : 'px-3 py-1.5'
                  } ${
                    active
                      ? 'bg-sky-500 text-white border-sky-600 shadow-[0_3px_0_#0369A1]'
                      : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300 shadow-[0_3px_0_#CBD5E1]'
                  }`}
                >
                  <span>{vp.label}</span>
                  <span
                    className={`text-[10px] font-tabular px-1.5 py-0.2 rounded-md ${
                      active ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {regionCleared}/{regionCountries.length}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleJumpToNextTarget}
            className={`rounded-xl bg-sky-100 hover:bg-sky-200/80 border-2 border-sky-300 text-sky-800 shadow-[0_3px_0_#7DD3FC] active:translate-y-[2px] active:shadow-none text-xs font-extrabold whitespace-nowrap flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
              isCompactModal ? 'px-2.5 py-1' : 'px-3 py-1.5'
            }`}
          >
            <Target className="w-3.5 h-3.5 text-sky-600" />
            <span>Next: {nextTargetCountry.name}</span>
          </button>
        </div>

        {/* Daylight Ocean Interactive SVG World Map Viewport */}
        <div className="px-3 sm:px-6 pb-3 flex-1 min-h-0 flex flex-col">
          <div className="relative flex-1 min-h-0 bg-gradient-to-b from-sky-100 to-sky-200 border-2 border-slate-200 rounded-2xl overflow-hidden shadow-inner">
            <svg
              ref={svgRef}
              viewBox={viewBoxString}
              preserveAspectRatio="xMidYMid meet"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUpOrCancel}
              onPointerCancel={handlePointerUpOrCancel}
              onWheel={handleWheel}
              className="w-full h-full touch-none select-none cursor-grab active:cursor-grabbing"
              role="img"
              aria-label="Interactive World Conquest Map"
            >
              <defs>
                <filter id="selected-glow" x="-30%" y="-30%" width="160%" height="160%">
                  <feDropShadow dx="0" dy="0" stdDeviation="2.6" floodColor="#0284C7" floodOpacity="0.55" />
                </filter>
                <filter id="pin-shadow" x="-50%" y="-50%" width="200%" height="200%">
                  <feDropShadow dx="0" dy="1.1" stdDeviation="1.1" floodColor="#0F172A" floodOpacity="0.4" />
                </filter>
              </defs>

              {/* Subtle light latitude / longitude grid */}
              <g stroke="rgba(14, 116, 144, 0.08)" strokeWidth="0.7" vectorEffect="non-scaling-stroke">
                {[78, 156, 235, 314, 392].map((y) => (
                  <line
                    key={`lat-${y}`}
                    x1="0"
                    y1={y}
                    x2={MAP_WIDTH}
                    y2={y}
                    stroke={y === 235 ? 'rgba(14, 116, 144, 0.14)' : undefined}
                    strokeDasharray={y === 235 ? undefined : '4 5'}
                  />
                ))}
                {[125, 250, 375, 500, 625, 750, 875].map((x) => (
                  <line
                    key={`lon-${x}`}
                    x1={x}
                    y1="0"
                    x2={x}
                    y2={MAP_HEIGHT}
                    stroke={x === 500 ? 'rgba(14, 116, 144, 0.14)' : undefined}
                    strokeDasharray={x === 500 ? undefined : '4 5'}
                  />
                ))}
              </g>

              {/* Non-playable landmass context */}
              <path
                d={BACKGROUND_LAND_PATH}
                fill="#CBD5E1"
                stroke="#94A3B8"
                strokeWidth="0.75"
                vectorEffect="non-scaling-stroke"
                onClick={() => setPreviewOpen(false)}
              />

              {/* 50 Interactive Playable Countries */}
              {WORLD_COUNTRIES.map((country) => {
                const shape = PLAYABLE_COUNTRY_SHAPES[country.isoNumeric];
                if (!shape) return null;

                const record = clearedCountries[country.id];
                const isConquered = Boolean(record);
                const bonusCleared = isBonusCleared(country, record);
                const isSelected = selectedCountry.id === country.id;
                const isNextTarget = nextTargetCountry.id === country.id;
                const isDailyHot = country.id === dailyHotCountry.id;
                const isHovered = hoveredCountryId === country.id;
                const dimmedByContinent =
                  activeContinent !== 'All' && country.continent !== activeContinent && !isSelected;

                // Bright light-arcade country palette:
                // - Available / Unconquered: warm-white (#FFFFFF, stroke #64748B, hover #FEF08A)
                // - Daily Hot Country: warm amber-gold (#FEF3C7, stroke #F59E0B)
                // - Conquered: vibrant emerald (#22C55E, stroke #15803D or #D97706 gold if bonus)
                // - Selected / Next Target: bold sky-blue (#0284C7) with crisp white border
                let fill = '#FFFFFF';
                let stroke = '#64748B';
                let strokeWidth = 1;

                if (isSelected) {
                  fill = isConquered ? '#22C55E' : isDailyHot && dailyHotAvailable ? '#F59E0B' : '#0284C7';
                  stroke = isConquered && bonusCleared ? '#FACC15' : '#FFFFFF';
                  strokeWidth = 2.1;
                } else if (isConquered) {
                  fill = isHovered ? '#4ADE80' : '#22C55E';
                  stroke = isDailyHot && dailyHotAvailable ? '#F59E0B' : bonusCleared ? '#D97706' : '#15803D';
                  strokeWidth = isDailyHot && dailyHotAvailable ? 2.1 : bonusCleared ? 1.8 : 1.15;
                } else if (isDailyHot && dailyHotAvailable) {
                  fill = isHovered ? '#FDE68A' : '#FEF3C7';
                  stroke = '#D97706';
                  strokeWidth = 1.9;
                } else if (isNextTarget) {
                  fill = '#0284C7';
                  stroke = '#FFFFFF';
                  strokeWidth = 1.7;
                } else if (isHovered) {
                  fill = '#FEF08A';
                  stroke = '#0284C7';
                  strokeWidth = 1.4;
                }

                return (
                  <g
                    key={country.id}
                    opacity={dimmedByContinent ? 0.35 : 1}
                    className="cursor-pointer transition-opacity duration-200"
                    onMouseEnter={() => setHoveredCountryId(country.id)}
                    onMouseLeave={() => setHoveredCountryId((prev) => (prev === country.id ? null : prev))}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCountryClick(country);
                    }}
                  >
                    <path
                      d={shape.d}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={strokeWidth}
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                      filter={isSelected ? 'url(#selected-glow)' : undefined}
                    />

                    {/* Generous mobile touch tap target centered on country */}
                    <circle
                      cx={shape.cx}
                      cy={shape.cy}
                      r={11 * pinScale}
                      fill="transparent"
                    />
                  </g>
                );
              })}

              {/* Crisp Pin Badges & Pulse Halos */}
              {WORLD_COUNTRIES.map((country) => {
                const shape = PLAYABLE_COUNTRY_SHAPES[country.isoNumeric];
                if (!shape) return null;

                const record = clearedCountries[country.id];
                const isConquered = Boolean(record);
                const bonusCleared = isBonusCleared(country, record);
                const isSelected = selectedCountry.id === country.id;
                const isNextTarget = nextTargetCountry.id === country.id;
                const isDailyHot = country.id === dailyHotCountry.id;
                const dimmedByContinent =
                  activeContinent !== 'All' && country.continent !== activeContinent && !isSelected;

                if (dimmedByContinent && !isSelected) return null;

                return (
                  <g
                    key={`pin-${country.id}`}
                    transform={`translate(${shape.cx}, ${shape.cy}) scale(${pinScale})`}
                    className="pointer-events-none"
                  >
                    {/* Daily Hot Country 2x COINS pulsing amber/gold badge */}
                    {isDailyHot && dailyHotAvailable && (
                      <g transform="translate(0, -11)">
                        <circle
                          cx={0}
                          cy={11}
                          r={12}
                          fill="none"
                          stroke="#F59E0B"
                          strokeWidth={2}
                          className="animate-map-pulse"
                        />
                        <g filter="url(#pin-shadow)">
                          <rect
                            x={-21}
                            y={-6.5}
                            width={42}
                            height={13}
                            rx={6.5}
                            fill="#F59E0B"
                            stroke="#FFFBEB"
                            strokeWidth={1.3}
                          />
                          <text
                            x={0}
                            y={2.4}
                            textAnchor="middle"
                            fontSize="7.2"
                            fontWeight="900"
                            fill="#451A03"
                            letterSpacing="0.3"
                          >
                            2× COINS
                          </text>
                        </g>
                      </g>
                    )}
                    {/* Pulse halo for Selected or Next Target */}
                    {(isSelected || isNextTarget) && (
                      <>
                        <circle
                          cx={0}
                          cy={0}
                          r={10}
                          fill="none"
                          stroke="#0284C7"
                          strokeWidth={isSelected ? 2.2 : 1.5}
                          className="animate-map-pulse"
                        />
                        {!isConquered && (
                          <circle
                            cx={0}
                            cy={0}
                            r={3.8}
                            fill="#0284C7"
                            stroke="#FFFFFF"
                            strokeWidth={1.4}
                          />
                        )}
                      </>
                    )}

                    {/* High-contrast dark-slate/white flag pin or gold star badge */}
                    {isConquered && (
                      <g filter="url(#pin-shadow)">
                        <circle
                          cx={0}
                          cy={0}
                          r={5.8}
                          fill={bonusCleared ? '#FACC15' : '#FFFFFF'}
                          stroke="#0F172A"
                          strokeWidth={1.25}
                        />
                        {bonusCleared ? (
                          <path
                            d="M0,-3.3 L0.95,-1.05 L3.3,-0.75 L1.55,0.85 L2.0,3.2 L0,2.0 L-2.0,3.2 L-1.55,0.85 L-3.3,-0.75 L-0.95,-1.05 Z"
                            fill="#713F12"
                          />
                        ) : (
                          <g transform="translate(-1.8, -2.8)">
                            <line
                              x1={0.4}
                              y1={0}
                              x2={0.4}
                              y2={5.6}
                              stroke="#0F172A"
                              strokeWidth={1.15}
                              strokeLinecap="round"
                            />
                            <path
                              d="M0.95,0.2 L4.6,1.35 L0.95,2.85 Z"
                              fill="#15803D"
                            />
                          </g>
                        )}
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>

            {/* Compact Light Legend Pill (bottom-left of daylight ocean viewport) */}
            <div className="hidden sm:flex absolute bottom-3 left-3 px-3 py-1.5 rounded-full bg-white/90 border-2 border-slate-200 backdrop-blur-xs items-center gap-3 text-[11px] font-extrabold text-slate-700 pointer-events-none shadow-sm">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-white border-2 border-slate-500" />
                Available
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0284C7] border border-white ring-1 ring-[#0284C7]" />
                Selected
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#22C55E] border border-[#15803D]" />
                Conquered
              </span>
              <span className="flex items-center gap-1.5">
                <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                Bonus Star
              </span>
            </div>

            {/* Tactile Arcade Zoom Controls (>= 40px touch hit targets) */}
            <div className="absolute top-2.5 right-2.5 sm:top-3 sm:right-3 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => handleZoomBy(1.35)}
                aria-label="Zoom in"
                className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl bg-white hover:bg-slate-50 border-2 border-slate-300 shadow-[0_3px_0_#CBD5E1] active:translate-y-[2px] active:shadow-none text-slate-800 flex items-center justify-center cursor-pointer transition"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleZoomBy(1 / 1.35)}
                aria-label="Zoom out"
                className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl bg-white hover:bg-slate-50 border-2 border-slate-300 shadow-[0_3px_0_#CBD5E1] active:translate-y-[2px] active:shadow-none text-slate-800 flex items-center justify-center cursor-pointer transition"
              >
                <Minus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleResetZoom}
                aria-label="Reset map view"
                title="Reset view"
                className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl bg-white hover:bg-slate-50 border-2 border-slate-300 shadow-[0_3px_0_#CBD5E1] active:translate-y-[2px] active:shadow-none text-slate-800 flex items-center justify-center cursor-pointer transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Clean Light-Arcade Bottom Target Bar (compact single-row on mobile) */}
        {previewOpen &&
          (isCompactModal ? (
            <div className="px-3 py-1.5 bg-white border-t-2 border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0 flex-1 flex items-center gap-2 overflow-hidden">
                <span className="text-lg leading-none shrink-0" aria-hidden="true">
                  {selectedCountry.flag}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <h3 className="font-display text-sm font-bold text-slate-900 truncate">
                      {selectedCountry.name}
                    </h3>
                    <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-300 font-tabular shrink-0">
                      Lv.{selectedCountry.levelNumber}
                    </span>
                    {selectedCountry.id === dailyHotCountry.id && (
                      <span
                        className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded-full border shrink-0 ${
                          dailyHotAvailable
                            ? 'bg-amber-300 text-amber-950 border-amber-500'
                            : 'bg-slate-100 text-slate-500 border-slate-300'
                        }`}
                      >
                        {dailyHotAvailable ? '2× DAILY BONUS' : '2× CLAIMED'}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 truncate">
                    <span className="inline-flex items-center gap-1 truncate">
                      <span
                        className="w-2 h-2 rounded-full shrink-0 border border-black/10"
                        style={{ backgroundColor: selectedBiome.badgeColor }}
                      />
                      {selectedBiome.name}
                    </span>
                    <span className="text-slate-300">•</span>
                    <span className="text-sky-700 font-extrabold font-tabular shrink-0">
                      Target: {selectedCountry.goalPercent}%
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onPlayLevel(selectedCountry.levelNumber);
                }}
                className="py-2 px-4 rounded-xl font-display font-bold text-sm tracking-wide text-white bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-500 hover:brightness-105 active:translate-y-[2px] active:shadow-none transition flex items-center justify-center gap-1.5 shadow-[0_3px_0_#047857] cursor-pointer shrink-0"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                PLAY
              </button>
            </div>
          ) : (
            <div className="px-4 sm:px-6 py-3 sm:py-3.5 bg-white border-t-2 border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <span className="text-xl leading-none" aria-hidden="true">
                    {selectedCountry.flag}
                  </span>
                  <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900 truncate">
                    {selectedCountry.name}
                  </h3>
                  <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-300 font-tabular">
                    Lv.{selectedCountry.levelNumber}
                  </span>

                  {selectedCountry.id === dailyHotCountry.id && (
                    <span
                      className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border flex items-center gap-1 ${
                        dailyHotAvailable
                          ? 'bg-amber-300 text-amber-950 border-amber-500 shadow-[0_2px_0_#D97706]'
                          : 'bg-slate-100 text-slate-500 border-slate-300'
                      }`}
                    >
                      {dailyHotAvailable ? '2× DAILY BONUS' : '2× DAILY CLAIMED'}
                    </span>
                  )}

                  {selectedRecord ? (
                    <span
                      className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border flex items-center gap-1 ${
                        selectedBonusCleared
                          ? 'bg-amber-100 text-amber-800 border-amber-300'
                          : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      }`}
                    >
                      {selectedBonusCleared && (
                        <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                      )}
                      {selectedBonusCleared ? 'BONUS CLEARED' : 'CONQUERED'}
                    </span>
                  ) : selectedIsNextTarget ? (
                    <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-700 border border-sky-300">
                      NEXT TARGET
                    </span>
                  ) : null}
                </div>

                {/* Compact Light Metadata Chips */}
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs font-bold">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 border border-slate-200 text-slate-800">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/10"
                      style={{ backgroundColor: selectedBiome.badgeColor }}
                    />
                    {selectedBiome.name}
                  </span>

                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-sky-50 border border-sky-200 text-sky-800 font-tabular">
                    <Compass className="w-3.5 h-3.5 text-sky-600" />
                    Target: {selectedCountry.goalPercent}%
                  </span>

                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border ${diffStyle.bg} ${diffStyle.text} ${diffStyle.border}`}
                  >
                    {selectedCountry.difficulty}
                  </span>

                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-tabular">
                    <Users className="w-3 h-3 text-slate-500" />
                    {selectedCountry.botCount} Rivals
                  </span>

                  {selectedRecord && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-tabular">
                      Best: {selectedRecord.bestPct.toFixed(1)}% •{' '}
                      {'★'.repeat(selectedRecord.stars)}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onPlayLevel(selectedCountry.levelNumber);
                  }}
                  className="flex-1 sm:flex-initial py-2.5 px-6 rounded-xl font-display font-bold text-base tracking-wide text-white bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-500 hover:brightness-105 active:translate-y-[2px] active:shadow-none transition flex items-center justify-center gap-2 shadow-[0_4px_0_#047857] cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-white" />
                  PLAY
                </button>
              </div>
            </div>
          ))}
      </div>
    </div>
  );
};
