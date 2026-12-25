import {
  COMBO_DECAY_DURATION,
  DASH_COOLDOWN,
  DASH_DURATION,
  DUNE_SANDSTORM_COOLDOWN,
  DUNE_SANDSTORM_DURATION,
  VOLT_SHOCK_COOLDOWN,
  YETI_VEIL_COOLDOWN,
  YETI_VEIL_DURATION,
  type PaperEngine,
} from '../game/PaperEngine';
import { POWERUP_CATALOG } from '../game/powerups';

export interface LiveHudTimersSnapshot {
  comboCount: number;
  comboFrac: number;
  speedSec: number;
  speedFrac: number;
  shieldSec: number;
  shieldFrac: number;
  magnetSec: number;
  magnetFrac: number;
  freezeSec: number;
  freezeFrac: number;
  veilSec: number;
  veilFrac: number;
  sandstormSec: number;
  sandstormFrac: number;
  dashActiveSec: number;
  dashCooldownSec: number;
  dashProgressPct: number;
  shockCooldownSec: number;
  shockProgressPct: number;
  veilCooldownSec: number;
  veilProgressPct: number;
  sandstormCooldownSec: number;
  sandstormProgressPct: number;
}

type Listener = (snap: LiveHudTimersSnapshot) => void;
const listeners = new Set<Listener>();

const sharedSnap: LiveHudTimersSnapshot = {
  comboCount: 0,
  comboFrac: 0,
  speedSec: 0,
  speedFrac: 0,
  shieldSec: 0,
  shieldFrac: 0,
  magnetSec: 0,
  magnetFrac: 0,
  freezeSec: 0,
  freezeFrac: 0,
  veilSec: 0,
  veilFrac: 0,
  sandstormSec: 0,
  sandstormFrac: 0,
  dashActiveSec: 0,
  dashCooldownSec: 0,
  dashProgressPct: 100,
  shockCooldownSec: 0,
  shockProgressPct: 100,
  veilCooldownSec: 0,
  veilProgressPct: 100,
  sandstormCooldownSec: 0,
  sandstormProgressPct: 100,
};

export function subscribeLiveHudTimers(cb: Listener): () => void {
  listeners.add(cb);
  cb(sharedSnap);
  return () => {
    listeners.delete(cb);
  };
}

export function publishLiveHudTimers(engine: PaperEngine): void {
  if (listeners.size === 0) return;
  const p = engine.getPlayer();
  if (!p) return;

  sharedSnap.comboCount = engine.getComboCount();
  sharedSnap.comboFrac = Math.max(0, Math.min(1, engine.getComboTimer() / COMBO_DECAY_DURATION));

  sharedSnap.speedSec = p.speedTimer;
  sharedSnap.speedFrac = Math.max(0, Math.min(1, p.speedTimer / POWERUP_CATALOG.speed.duration));

  sharedSnap.shieldSec = p.shieldTimer;
  sharedSnap.shieldFrac = Math.max(0, Math.min(1, p.shieldTimer / POWERUP_CATALOG.shield.duration));

  sharedSnap.magnetSec = p.magnetTimer;
  sharedSnap.magnetFrac = Math.max(0, Math.min(1, p.magnetTimer / POWERUP_CATALOG.magnet.duration));

  sharedSnap.freezeSec = p.freezePulseTimer;
  sharedSnap.freezeFrac = Math.max(0, Math.min(1, p.freezePulseTimer / POWERUP_CATALOG.freeze.duration));

  sharedSnap.veilSec = p.veilTimer;
  sharedSnap.veilFrac = Math.max(0, Math.min(1, p.veilTimer / YETI_VEIL_DURATION));

  sharedSnap.sandstormSec = p.sandstormTimer;
  sharedSnap.sandstormFrac = Math.max(0, Math.min(1, p.sandstormTimer / DUNE_SANDSTORM_DURATION));

  sharedSnap.dashActiveSec = p.dashTimer;
  sharedSnap.dashCooldownSec = p.dashCooldown;
  sharedSnap.dashProgressPct =
    p.dashTimer > 0
      ? (p.dashTimer / DASH_DURATION) * 100
      : p.dashCooldown > 0
        ? ((DASH_COOLDOWN - p.dashCooldown) / DASH_COOLDOWN) * 100
        : 100;

  sharedSnap.shockCooldownSec = p.shockCooldown;
  sharedSnap.shockProgressPct =
    p.shockCooldown > 0
      ? ((VOLT_SHOCK_COOLDOWN - p.shockCooldown) / VOLT_SHOCK_COOLDOWN) * 100
      : 100;

  sharedSnap.veilCooldownSec = p.veilCooldown;
  sharedSnap.veilProgressPct =
    p.veilTimer > 0
      ? (p.veilTimer / YETI_VEIL_DURATION) * 100
      : p.veilCooldown > 0
        ? ((YETI_VEIL_COOLDOWN - p.veilCooldown) / YETI_VEIL_COOLDOWN) * 100
        : 100;

  sharedSnap.sandstormCooldownSec = p.sandstormCooldown;
  sharedSnap.sandstormProgressPct =
    p.sandstormTimer > 0
      ? (p.sandstormTimer / DUNE_SANDSTORM_DURATION) * 100
      : p.sandstormCooldown > 0
        ? ((DUNE_SANDSTORM_COOLDOWN - p.sandstormCooldown) / DUNE_SANDSTORM_COOLDOWN) * 100
        : 100;

  for (const cb of listeners) {
    cb(sharedSnap);
  }
}
