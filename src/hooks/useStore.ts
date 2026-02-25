import { create } from 'zustand';
import type { Camera, ThreatEvent, FrameAnalysis, SessionStats } from '../types';

interface GuardianStore {
  // Cameras
  cameras: Camera[];
  addCamera: (camera: Camera) => void;
  updateCameraState: (id: string, updates: Partial<Camera>) => void;
  removeCamera: (id: string) => void;

  // Threats
  threats: ThreatEvent[];
  addThreat: (event: ThreatEvent) => void;
  resolveThreat: (id: string) => void;
  clearAllThreats: () => void;

  // Analysis (latest per camera)
  analyses: Record<string, FrameAnalysis>;
  setAnalysis: (cameraId: string, analysis: FrameAnalysis) => void;

  // Session
  session: SessionStats;
  incrementAlert: (isCritical: boolean) => void;

  // UI
  selectedCameraId: string | null;
  setSelectedCamera: (id: string | null) => void;
  isSoundEnabled: boolean;
  toggleSound: () => void;
}

export const useGuardianStore = create<GuardianStore>((set) => ({
  cameras: [],
  threats: [],
  analyses: {},
  selectedCameraId: null,
  isSoundEnabled: true,

  session: {
    startTime: Date.now(),
    totalAlertsGenerated: 0,
    criticalAlerts: 0,
    resolvedAlerts: 0,
    camerasMonitored: 0,
  },

  // ─── Camera Actions ─────────────────────────────────────────────────────────
  addCamera: (camera) =>
    set((s) => ({
      cameras: [...s.cameras, camera],
      session: { ...s.session, camerasMonitored: s.cameras.length + 1 },
    })),

  updateCameraState: (id, updates) =>
    set((s) => ({
      cameras: s.cameras.map((c) => (c.id === id ? { ...c, ...updates } : c)),
    })),

  removeCamera: (id) =>
    set((s) => ({ cameras: s.cameras.filter((c) => c.id !== id) })),

  // ─── Threat Actions ─────────────────────────────────────────────────────────
  addThreat: (event) =>
    set((s) => ({
      threats: [event, ...s.threats].slice(0, 100), // Keep last 100
    })),

  resolveThreat: (id) =>
    set((s) => ({
      threats: s.threats.map((t) =>
        t.id === id ? { ...t, resolved: true, resolvedAt: Date.now() } : t
      ),
      session: { ...s.session, resolvedAlerts: s.session.resolvedAlerts + 1 },
    })),

  clearAllThreats: () => set({ threats: [] }),

  // ─── Analysis Actions ───────────────────────────────────────────────────────
  setAnalysis: (cameraId, analysis) =>
    set((s) => ({ analyses: { ...s.analyses, [cameraId]: analysis } })),

  // ─── Session ────────────────────────────────────────────────────────────────
  incrementAlert: (isCritical) =>
    set((s) => ({
      session: {
        ...s.session,
        totalAlertsGenerated: s.session.totalAlertsGenerated + 1,
        criticalAlerts: s.session.criticalAlerts + (isCritical ? 1 : 0),
      },
    })),

  // ─── UI ─────────────────────────────────────────────────────────────────────
  setSelectedCamera: (id) => set({ selectedCameraId: id }),
  toggleSound: () => set((s) => ({ isSoundEnabled: !s.isSoundEnabled })),
}));
