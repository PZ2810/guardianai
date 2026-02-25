// ─── Agent State Machine ───────────────────────────────────────────────────

export type AgentState = 'IDLE' | 'WATCHING' | 'ALERT' | 'ESCALATED' | 'RESOLVED';

export type ThreatLevel = 'none' | 'low' | 'medium' | 'high' | 'critical';

// ─── Detection Types ────────────────────────────────────────────────────────

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
  confidence: number;
}

export interface DetectedObject {
  id: string;
  label: string;
  confidence: number;
  bbox: BoundingBox;
  firstSeen: number;
  lastSeen: number;
  isStationary: boolean;
}

export interface DetectedPerson {
  id: string;
  bbox: BoundingBox;
  firstSeen: number;
  lastSeen: number;
  isLoitering: boolean;
  dwellTimeMs: number;
  zone?: string;
}

// ─── Frame Analysis ─────────────────────────────────────────────────────────

export interface FrameAnalysis {
  timestamp: number;
  cameraId: string;
  persons: DetectedPerson[];
  objects: DetectedObject[];
  sceneDescription: string;
  rawFrame?: ImageData;
}

// ─── Threat System ──────────────────────────────────────────────────────────

export interface ThreatEvent {
  id: string;
  cameraId: string;
  cameraLabel: string;
  timestamp: number;
  level: ThreatLevel;
  score: number; // 0-100
  type: ThreatType;
  description: string;       // Moondream scene narration
  aiSummary: string;         // Claude-generated plain English alert
  resolved: boolean;
  resolvedAt?: number;
  evidence?: DetectedObject | DetectedPerson;
}

export type ThreatType =
  | 'LOITERING'
  | 'ABANDONED_OBJECT'
  | 'RESTRICTED_ZONE'
  | 'CROWD_FORMING'
  | 'PERSON_FALL'
  | 'UNUSUAL_BEHAVIOR'
  | 'FIRE_SMOKE'
  | 'MULTIPLE_PERSONS'
  | 'UNKNOWN';

// ─── Camera ─────────────────────────────────────────────────────────────────

export interface Camera {
  id: string;
  label: string;
  location: string;
  isActive: boolean;
  stream?: MediaStream;
  streamId?: string;
  agentState: AgentState;
  lastAnalysis?: FrameAnalysis;
  currentThreatScore: number;
}

// ─── Session ────────────────────────────────────────────────────────────────

export interface SessionStats {
  startTime: number;
  totalAlertsGenerated: number;
  criticalAlerts: number;
  resolvedAlerts: number;
  camerasMonitored: number;
}
