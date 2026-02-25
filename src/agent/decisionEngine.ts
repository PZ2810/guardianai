import type { DetectedPerson, DetectedObject, ThreatType, ThreatEvent } from '../types';
import { v4 as uuidv4 } from 'crypto';

/**
 * GuardianAI Decision Engine
 * Scores threats autonomously and decides when to fire alerts.
 * This is the agent's "brain" — it never waits for user input.
 */

// ─── Scoring Rules ───────────────────────────────────────────────────────────

const SCORING_RULES: Record<ThreatType, number> = {
  LOITERING: 55,
  ABANDONED_OBJECT: 70,
  RESTRICTED_ZONE: 80,
  CROWD_FORMING: 50,
  PERSON_FALL: 90,
  UNUSUAL_BEHAVIOR: 60,
  FIRE_SMOKE: 95,
  MULTIPLE_PERSONS: 35,
  UNKNOWN: 40,
};

// Loitering threshold in milliseconds
const LOITERING_THRESHOLD_MS = 30_000; // 30 seconds
const ABANDONED_OBJECT_THRESHOLD_MS = 20_000; // 20 seconds

// ─── Threat Detection Rules ──────────────────────────────────────────────────

export interface DetectionResult {
  hasThreat: boolean;
  threatType: ThreatType;
  score: number;
  evidence?: DetectedPerson | DetectedObject;
  rawDescription: string;
}

export function evaluateThreats(
  persons: DetectedPerson[],
  objects: DetectedObject[],
  restrictedZones: string[] = []
): DetectionResult {
  const results: DetectionResult[] = [];

  // Rule 1: Loitering detection
  for (const person of persons) {
    if (person.dwellTimeMs > LOITERING_THRESHOLD_MS) {
      results.push({
        hasThreat: true,
        threatType: 'LOITERING',
        score: SCORING_RULES.LOITERING + Math.min(20, person.dwellTimeMs / 10000),
        evidence: person,
        rawDescription: `Person has been stationary for ${Math.floor(person.dwellTimeMs / 1000)}s`,
      });
    }
  }

  // Rule 2: Abandoned object detection
  for (const obj of objects) {
    if (obj.isStationary && (Date.now() - obj.firstSeen) > ABANDONED_OBJECT_THRESHOLD_MS) {
      const dwellSeconds = Math.floor((Date.now() - obj.firstSeen) / 1000);
      results.push({
        hasThreat: true,
        threatType: 'ABANDONED_OBJECT',
        score: SCORING_RULES.ABANDONED_OBJECT,
        evidence: obj,
        rawDescription: `${obj.label} left unattended for ${dwellSeconds}s`,
      });
    }
  }

  // Rule 3: Restricted zone violation
  for (const person of persons) {
    if (person.zone && restrictedZones.includes(person.zone)) {
      results.push({
        hasThreat: true,
        threatType: 'RESTRICTED_ZONE',
        score: SCORING_RULES.RESTRICTED_ZONE,
        evidence: person,
        rawDescription: `Person detected in restricted zone: ${person.zone}`,
      });
    }
  }

  // Rule 4: Crowd forming
  if (persons.length >= 4) {
    results.push({
      hasThreat: true,
      threatType: 'CROWD_FORMING',
      score: SCORING_RULES.CROWD_FORMING + persons.length * 3,
      rawDescription: `${persons.length} persons detected in frame`,
    });
  }

  // Rule 5: Person fall (sudden bounding box change to horizontal)
  for (const person of persons) {
    const { width, height } = person.bbox;
    if (width > height * 1.5) { // Horizontal aspect ratio = fallen
      results.push({
        hasThreat: true,
        threatType: 'PERSON_FALL',
        score: SCORING_RULES.PERSON_FALL,
        evidence: person,
        rawDescription: 'Person appears to have fallen — possible medical emergency',
      });
    }
  }

  // Return highest scoring threat
  if (results.length === 0) {
    return {
      hasThreat: false,
      threatType: 'UNKNOWN',
      score: 0,
      rawDescription: 'No threats detected',
    };
  }

  return results.reduce((max, r) => r.score > max.score ? r : max);
}

// ─── Alert Generation ────────────────────────────────────────────────────────

export function shouldFireAlert(
  score: number,
  lastAlertTime: number,
  cooldownMs: number = 10_000
): boolean {
  if (score < 40) return false;
  if (Date.now() - lastAlertTime < cooldownMs) return false;
  return true;
}

export function buildThreatEvent(
  cameraId: string,
  cameraLabel: string,
  detection: DetectionResult,
  aiSummary: string
): ThreatEvent {
  return {
    id: Math.random().toString(36).slice(2),
    cameraId,
    cameraLabel,
    timestamp: Date.now(),
    level: scoreToLevel(detection.score),
    score: Math.round(detection.score),
    type: detection.threatType,
    description: detection.rawDescription,
    aiSummary,
    resolved: false,
    evidence: detection.evidence,
  };
}

function scoreToLevel(score: number) {
  if (score < 25) return 'low' as const;
  if (score < 50) return 'medium' as const;
  if (score < 75) return 'high' as const;
  return 'critical' as const;
}
