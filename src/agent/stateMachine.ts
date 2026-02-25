import type { AgentState, ThreatLevel } from '../types';

/**
 * GuardianAI State Machine
 * Manages transitions between agent operational states autonomously.
 *
 * States:
 *   IDLE       → No persons/objects detected in frame
 *   WATCHING   → Activity detected, monitoring closely
 *   ALERT      → Threat scored above threshold, alert generated
 *   ESCALATED  → Critical threat, immediate action required
 *   RESOLVED   → Threat has cleared, returning to watch
 */

export interface StateMachineContext {
  currentState: AgentState;
  threatScore: number;
  framesSinceLastActivity: number;
  framesInCurrentState: number;
}

// Thresholds for state transitions
const THRESHOLDS = {
  ACTIVITY_DETECTED: 0.3,       // Confidence to move IDLE → WATCHING
  ALERT_TRIGGER: 40,             // Score to move WATCHING → ALERT
  ESCALATION_TRIGGER: 75,        // Score to move ALERT → ESCALATED
  RESOLUTION_COOLDOWN: 20,       // Frames of low score before RESOLVED
  IDLE_COOLDOWN: 60,             // Frames of no activity before IDLE
} as const;

export function transitionState(
  ctx: StateMachineContext,
  personsDetected: number,
  currentScore: number
): AgentState {
  const { currentState, framesSinceLastActivity } = ctx;

  switch (currentState) {
    case 'IDLE':
      if (personsDetected > 0 || currentScore > 10) {
        return 'WATCHING';
      }
      return 'IDLE';

    case 'WATCHING':
      if (currentScore >= THRESHOLDS.ALERT_TRIGGER) {
        return 'ALERT';
      }
      if (framesSinceLastActivity > THRESHOLDS.IDLE_COOLDOWN) {
        return 'IDLE';
      }
      return 'WATCHING';

    case 'ALERT':
      if (currentScore >= THRESHOLDS.ESCALATION_TRIGGER) {
        return 'ESCALATED';
      }
      if (currentScore < 20 && ctx.framesInCurrentState > THRESHOLDS.RESOLUTION_COOLDOWN) {
        return 'RESOLVED';
      }
      return 'ALERT';

    case 'ESCALATED':
      if (currentScore < 40 && ctx.framesInCurrentState > THRESHOLDS.RESOLUTION_COOLDOWN) {
        return 'ALERT';
      }
      return 'ESCALATED';

    case 'RESOLVED':
      // Always transition back to WATCHING after resolution
      return 'WATCHING';

    default:
      return 'IDLE';
  }
}

export function threatLevelFromScore(score: number): ThreatLevel {
  if (score === 0) return 'none';
  if (score < 25) return 'low';
  if (score < 50) return 'medium';
  if (score < 75) return 'high';
  return 'critical';
}

export function stateColor(state: AgentState): string {
  switch (state) {
    case 'IDLE': return '#4ade80';       // green
    case 'WATCHING': return '#facc15';   // yellow
    case 'ALERT': return '#f97316';      // orange
    case 'ESCALATED': return '#ef4444';  // red
    case 'RESOLVED': return '#60a5fa';   // blue
    default: return '#6b7280';
  }
}
