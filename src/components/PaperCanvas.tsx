import React, { useEffect, useRef } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { soundFx } from '../audio/soundFx';
import { FIXED_DT, type PaperEngine, type PaperEvent, type PaperHudSnapshot } from '../game/PaperEngine';
import type { QualityTier } from '../engine/QualityManager';
import { PaperRenderer, type CapturePopupSpawn } from '../renderer/PaperRenderer';
import { getActiveFpsLimit } from '../utils/fpsLimit';
import { publishLiveHudTimers } from '../utils/liveHudBridge';

export interface FpsStats {
  fps: number;
  frameMs: number;
  maxFrameMs: number;
  updateMs: number;
  renderMs: number;
  calls: number;
  triangles: number;
  tier: QualityTier;
}

interface PaperCanvasProps {
  engineRef: React.MutableRefObject<PaperEngine>;
  rendererRef: React.MutableRefObject<PaperRenderer | null>;
  paused?: boolean;
  onHudUpdate: (snapshot: PaperHudSnapshot) => void;
  onEvents: (events: PaperEvent[], playerId: number | null) => void;
  onCapturePopup: (popup: CapturePopupSpawn) => void;
  onFpsUpdate?: (stats: FpsStats) => void;
}

const JOY_RADIUS = 50;
const JOYSTICK_DEADZONE_PX = 10;

export const PaperCanvas: React.FC<PaperCanvasProps> = ({
  engineRef,
  rendererRef,
  paused = false,
  onHudUpdate,
  onEvents,
  onCapturePopup,
  onFpsUpdate,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onHudUpdateRef = useRef(onHudUpdate);
  const onEventsRef = useRef(onEvents);
  const onCapturePopupRef = useRef(onCapturePopup);
  const onFpsUpdateRef = useRef(onFpsUpdate);
  const pausedRef = useRef(paused);

  useEffect(() => {
    onHudUpdateRef.current = onHudUpdate;
    onEventsRef.current = onEvents;
    onCapturePopupRef.current = onCapturePopup;
    onFpsUpdateRef.current = onFpsUpdate;
  }, [onHudUpdate, onEvents, onCapturePopup, onFpsUpdate]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  const activePointerIdRef = useRef<number | null>(null);
  const joyOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pointerInputRef = useRef<{ active: boolean; dx: number; dy: number }>({
    active: false,
    dx: 0,
    dy: 0,
  });
  const joyRingRef = useRef<HTMLDivElement | null>(null);
  const joyKnobRef = useRef<HTMLDivElement | null>(null);
  const containerRectRef = useRef<DOMRect | null>(null);
  const actionQueueRef = useRef<{
    dash: boolean;
    ability: boolean;
    unlockAudio: boolean;
    clearControl: boolean;
  }>({
    dash: false,
    ability: false,
    unlockAudio: false,
    clearControl: false,
  });
  const dangerChevronRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const engine = engineRef.current;
    const renderer = new PaperRenderer(container);
    rendererRef.current = renderer;
    renderer.setDangerChevronCallback((state) => {
      const el = dangerChevronRef.current;
      if (!el) return;
      if (!state || !state.visible) {
        if (el.style.display !== 'none') {
          el.style.display = 'none';
        }
        return;
      }
      if (el.style.display !== 'block') {
        el.style.display = 'block';
      }
      el.style.transform = `translate3d(${state.x}px, ${state.y}px, 0) translate(-50%, -50%) rotate(${state.angleDeg}deg)`;
    });

    const updateContainerRect = () => {
      containerRectRef.current = container.getBoundingClientRect();
    };
    updateContainerRect();
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            updateContainerRect();
            renderer.resize();
          })
        : null;
    resizeObserver?.observe(container);

    const handleResize = () => {
      updateContainerRect();
      renderer.resize();
    };
    window.addEventListener('resize', handleResize, { passive: true });

    const heldDirs = new Set<'up' | 'down' | 'left' | 'right'>();

    const updateKeyboardSteering = () => {
      if (engine.phase !== 'playing') return;

      const up = heldDirs.has('up');
      const down = heldDirs.has('down');
      const left = heldDirs.has('left');
      const right = heldDirs.has('right');

      let vx = 0;
      let vy = 0;
      if (up) vy -= 1;
      if (down) vy += 1;
      if (left) vx -= 1;
      if (right) vx += 1;

      const len = Math.hypot(vx, vy);
      if (len === 0) {
        engine.clearPlayerControl();
        return;
      }

      // Pure screen-relative normalized 2D target vector (e.g. S+A => (-0.707, +0.707))
      engine.setPlayerTargetVector(vx / len, vy / len);
    };

    const resolveControlDir = (
      e: KeyboardEvent
    ): 'up' | 'down' | 'left' | 'right' | null => {
      const code = e.code;
      const key = e.key.toLowerCase();
      if (code === 'KeyW' || code === 'ArrowUp' || code === 'KeyZ' || key === 'z') {
        return 'up';
      }
      if (code === 'KeyS' || code === 'ArrowDown' || key === 's') {
        return 'down';
      }
      if (code === 'KeyA' || code === 'ArrowLeft' || code === 'KeyQ' || key === 'q') {
        return 'left';
      }
      if (code === 'KeyD' || code === 'ArrowRight' || key === 'd') {
        return 'right';
      }
      return null;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.ctrlKey || e.metaKey) return;

      if (e.code === 'Space' && engine.phase === 'playing') {
        e.preventDefault();
        actionQueueRef.current.unlockAudio = true;
        actionQueueRef.current.dash = true;
        return;
      }
      if (e.code === 'KeyE' && engine.phase === 'playing') {
        e.preventDefault();
        actionQueueRef.current.unlockAudio = true;
        actionQueueRef.current.ability = true;
        return;
      }
      const dir = resolveControlDir(e);
      if (dir) {
        e.preventDefault();
        actionQueueRef.current.unlockAudio = true;
        actionQueueRef.current.clearControl = false;
        heldDirs.add(dir);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const dir = resolveControlDir(e);
      if (dir && heldDirs.delete(dir) && heldDirs.size === 0) {
        actionQueueRef.current.clearControl = true;
      }
    };

    const handleBlur = () => {
      heldDirs.clear();
      pointerInputRef.current.active = false;
      actionQueueRef.current.clearControl = true;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp, { passive: true });
    window.addEventListener('blur', handleBlur, { passive: true });

    let rafId = 0;
    let lastTime = performance.now();
    let lastRenderClock = lastTime;
    let accumulator = 0;
    let hudTimer = 0;
    let fpsFrames = 0;
    let fpsAccum = 0;
    let maxFrameMs = 0;
    let updateMsAccum = 0;
    let renderMsAccum = 0;
    let smoothedRenderDt = 1 / 60;
    let lastPhase = engine.phase;
    let lastHudSignature = '';
    const hudInterval = 0.14; // ~7 Hz fixed HUD snapshot cadence

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);

      const fpsLimit = getActiveFpsLimit();
      if (fpsLimit > 0) {
        const minInterval = 1000 / fpsLimit;
        const elapsed = now - lastTime;
        if (elapsed < minInterval - 1) {
          return;
        }
        lastTime = now - (elapsed % minInterval);
      } else {
        lastTime = now;
      }

      const rawDtMs = Math.max(0, now - lastRenderClock);
      lastRenderClock = now;
      const frameDt = Math.min(0.05, rawDtMs / 1000);
      if (rawDtMs > maxFrameMs) maxFrameMs = rawDtMs;
      smoothedRenderDt = smoothedRenderDt * 0.72 + frameDt * 0.28;
      renderer.recordFrameTime(rawDtMs);

      const tUpdateStart = performance.now();
      const aq = actionQueueRef.current;
      if (aq.unlockAudio) {
        aq.unlockAudio = false;
        soundEngine.unlock();
        soundFx.unlock();
      }
      if (!pausedRef.current) {
        if (aq.dash) {
          aq.dash = false;
          if (engine.triggerPlayerDash()) {
            soundFx.playDashWhoosh();
          }
        }
        if (aq.ability) {
          aq.ability = false;
          const triggered = engine.triggerPlayerAbility();
          if (triggered === 'thunder_shock') {
            soundEngine.playThunderShock();
            soundFx.playShockZap();
          } else if (triggered === 'glacial_veil') {
            soundEngine.playGlacialVeil();
          } else if (triggered === 'sandstorm') {
            soundEngine.playSandstorm();
            soundFx.playDashWhoosh(0.28);
          }
        }
        if (heldDirs.size > 0) {
          updateKeyboardSteering();
        } else if (pointerInputRef.current.active && engine.phase === 'playing') {
          engine.setPlayerTargetVector(
            pointerInputRef.current.dx,
            pointerInputRef.current.dy
          );
        } else if (aq.clearControl) {
          aq.clearControl = false;
          engine.clearPlayerControl();
        }
        accumulator += frameDt;
        let steps = 0;
        while (accumulator >= FIXED_DT && steps < 4) {
          engine.step(FIXED_DT);
          accumulator -= FIXED_DT;
          steps++;
        }
        if (steps >= 4) {
          accumulator = 0;
        }
      } else {
        accumulator = 0;
      }

      const player = engine.getPlayer();
      const playerId = player ? player.id : null;
      const events = engine.drainEvents();
      let hadCapture = false;
      if (events.length > 0) {
        for (let i = 0; i < events.length; i++) {
          if (events[i].type === 'capture') {
            hadCapture = true;
            break;
          }
        }
        renderer.handleEvents(events, playerId, onCapturePopupRef.current);
        onEventsRef.current(events, playerId);
      }
      const tUpdateEnd = performance.now();
      const frameUpdateMs = tUpdateEnd - tUpdateStart;
      updateMsAccum += frameUpdateMs;

      if (engine.phase === 'playing') {
        publishLiveHudTimers(engine);
      }

      hudTimer += pausedRef.current ? 0 : frameDt;
      const phaseChanged = engine.phase !== lastPhase;
      let snap: PaperHudSnapshot | null = null;
      let frameHudMs = 0;
      if (phaseChanged || (engine.phase === 'playing' && hudTimer >= hudInterval)) {
        const tHudStart = performance.now();
        hudTimer = 0;
        lastPhase = engine.phase;
        snap = engine.getHudSnapshot();
        const ap = snap.activePowerUps;
        const sig = `${snap.phase}|${snap.playerPercent.toFixed(1)}|${snap.roundKills}|${snap.coinsEarnedRun}|${snap.comboCount}|${snap.comboTimer > 0 ? 1 : 0}|${snap.leaderId}|${ap.speed > 0 ? 1 : 0}|${ap.shield > 0 ? 1 : 0}|${ap.magnet > 0 ? 1 : 0}|${ap.freeze > 0 ? 1 : 0}|${ap.dash > 0 ? 1 : 0}|${ap.dashCooldown > 0 ? 1 : 0}|${ap.shockCooldown > 0 ? 1 : 0}|${ap.veil > 0 ? 1 : 0}|${ap.veilCooldown > 0 ? 1 : 0}|${ap.sandstorm > 0 ? 1 : 0}|${ap.sandstormCooldown > 0 ? 1 : 0}|${snap.leaderboard[0]?.percent.toFixed(1) ?? ''}`;
        if (phaseChanged || sig !== lastHudSignature) {
          lastHudSignature = sig;
          onHudUpdateRef.current(snap);
        }
        frameHudMs = performance.now() - tHudStart;
      }

      const leaderId = snap ? snap.leaderId : engine.getLeaderId();
      const tRenderStart = performance.now();
      renderer.render(engine, accumulator, smoothedRenderDt, leaderId);
      const tRenderEnd = performance.now();
      const frameRenderMs = tRenderEnd - tRenderStart;
      renderMsAccum += frameRenderMs;

      if (import.meta.env.DEV && rawDtMs > 24 && rawDtMs < 500) {
        const spikeCause =
          frameUpdateMs >= frameRenderMs && frameUpdateMs >= frameHudMs
            ? hadCapture
              ? 'capture'
              : 'ai'
            : frameHudMs >= frameRenderMs
              ? 'hud'
              : 'render';
        console.warn('[perf-spike]', {
          totalMs: Number(rawDtMs.toFixed(1)),
          cause: spikeCause,
          updateMs: Number(frameUpdateMs.toFixed(1)),
          renderMs: Number(frameRenderMs.toFixed(1)),
          hudMs: Number(frameHudMs.toFixed(1)),
        });
      }

      fpsFrames++;
      fpsAccum += rawDtMs;
      if (fpsAccum >= 1000) {
        const avgMs = fpsAccum / fpsFrames;
        const fps = Math.round(1000 / Math.max(1, avgMs));
        const info = renderer.getRenderInfo();
        onFpsUpdateRef.current?.({
          fps,
          frameMs: Number(avgMs.toFixed(1)),
          maxFrameMs: Number(maxFrameMs.toFixed(1)),
          updateMs: Number((updateMsAccum / fpsFrames).toFixed(1)),
          renderMs: Number((renderMsAccum / fpsFrames).toFixed(1)),
          calls: info.calls,
          triangles: info.triangles,
          tier: renderer.getQualityTier(),
        });
        fpsFrames = 0;
        fpsAccum = 0;
        maxFrameMs = 0;
        updateMsAccum = 0;
        renderMsAccum = 0;
      }
    };

    onHudUpdateRef.current(engine.getHudSnapshot());
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      renderer.setDangerChevronCallback(null);
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [engineRef, rendererRef]);

  // Desktop mouse drag + mobile touch virtual floating joystick (ref-driven, zero React re-renders)
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const engine = engineRef.current;
    if (engine.phase !== 'playing') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (activePointerIdRef.current !== null) return;

    activePointerIdRef.current = e.pointerId;
    joyOriginRef.current.x = e.clientX;
    joyOriginRef.current.y = e.clientY;
    pointerInputRef.current.active = false;
    actionQueueRef.current.unlockAudio = true;
    actionQueueRef.current.clearControl = false;
    e.currentTarget.setPointerCapture(e.pointerId);

    if (joyRingRef.current) {
      joyRingRef.current.style.display = 'block';
      joyRingRef.current.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%)`;
    }
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = `translate3d(${JOY_RADIUS}px, ${JOY_RADIUS}px, 0) translate(-50%, -50%)`;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const engine = engineRef.current;
    if (activePointerIdRef.current !== e.pointerId || engine.phase !== 'playing') return;

    const dx = e.clientX - joyOriginRef.current.x;
    const dy = e.clientY - joyOriginRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(JOY_RADIUS, dist);
    const ang = Math.atan2(dy, dx);

    if (joyKnobRef.current) {
      const kx = JOY_RADIUS + Math.cos(ang) * clamped;
      const ky = JOY_RADIUS + Math.sin(ang) * clamped;
      joyKnobRef.current.style.transform = `translate3d(${kx}px, ${ky}px, 0) translate(-50%, -50%)`;
    }

    if (dist > JOYSTICK_DEADZONE_PX) {
      pointerInputRef.current.active = true;
      pointerInputRef.current.dx = dx;
      pointerInputRef.current.dy = dy;
    }
  };

  const endPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    pointerInputRef.current.active = false;
    actionQueueRef.current.clearControl = true;
    if (joyRingRef.current) {
      joyRingRef.current.style.display = 'none';
    }
  };

  return (
    <div
      className="fixed inset-0 z-0 cursor-crosshair touch-none select-none overscroll-none"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endPointer}
      onPointerCancel={endPointer}
    >
      <div ref={containerRef} className="w-full h-full touch-none select-none" />

      <div
        ref={joyRingRef}
        className="fixed top-0 left-0 z-25 pointer-events-none rounded-full border-2 border-slate-500/35 bg-white/45 shadow-lg"
        style={{
          display: 'none',
          width: JOY_RADIUS * 2,
          height: JOY_RADIUS * 2,
          contain: 'layout style',
          willChange: 'transform',
        }}
      >
        <div
          ref={joyKnobRef}
          className="absolute top-0 left-0 rounded-full bg-slate-800/75 shadow-md"
          style={{
            width: 34,
            height: 34,
            transform: `translate3d(${JOY_RADIUS}px, ${JOY_RADIUS}px, 0) translate(-50%, -50%)`,
            willChange: 'transform',
          }}
        />
      </div>
      {/* Minimal screen-border red directional chevron when a threatening bot is near/off camera edge */}
      <div
        ref={dangerChevronRef}
        aria-hidden="true"
        className="fixed top-0 left-0 z-25 pointer-events-none"
        style={{
          display: 'none',
          contain: 'layout style',
          willChange: 'transform',
        }}
      >
        <svg
          width="32"
          height="32"
          viewBox="0 0 32 32"
          className="drop-shadow-[0_2px_8px_rgba(239,68,68,0.8)]"
        >
          <path
            d="M27 16L10 6l4.2 10L10 26l17-10z"
            fill="#EF4444"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
};
