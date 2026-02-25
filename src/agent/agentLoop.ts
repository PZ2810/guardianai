import type { Camera, FrameAnalysis, ThreatEvent } from '../types';
import { transitionState, threatLevelFromScore, type StateMachineContext } from './stateMachine';
import { evaluateThreats, shouldFireAlert, buildThreatEvent } from './decisionEngine';
import { detectPersonsAndObjects } from '../vision/yoloDetector';
import { describeScene } from '../vision/moondream';
import { generateSecurityAlert } from '../llm/claudeAlert';

/**
 * GuardianAI Core Agent Loop
 *
 * Runs every 500ms per camera. This is the autonomous perception-decision-action cycle.
 * The agent:
 *   1. Captures frame from live video
 *   2. Runs YOLO detection (persons + objects)
 *   3. Moondream describes the scene in natural language
 *   4. Decision engine scores threats
 *   5. State machine transitions
 *   6. If threat threshold met → Claude generates alert
 *   7. Alert pushed to UI
 *
 * No user interaction required. This runs forever until stopped.
 */

const LOOP_INTERVAL_MS = 500;

export interface AgentLoopCallbacks {
  onAnalysis: (cameraId: string, analysis: FrameAnalysis) => void;
  onThreat: (event: ThreatEvent) => void;
  onStateChange: (cameraId: string, state: Camera['agentState']) => void;
  onScoreUpdate: (cameraId: string, score: number) => void;
}

export class CameraAgent {
  private camera: Camera;
  private callbacks: AgentLoopCallbacks;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private lastAlertTime = 0;
  private stateCtx: StateMachineContext = {
    currentState: 'IDLE',
    threatScore: 0,
    framesSinceLastActivity: 0,
    framesInCurrentState: 0,
  };
  private canvas: HTMLCanvasElement;
  private ctx2d: CanvasRenderingContext2D;

  constructor(camera: Camera, callbacks: AgentLoopCallbacks) {
    this.camera = camera;
    this.callbacks = callbacks;
    this.canvas = document.createElement('canvas');
    this.canvas.width = 640;
    this.canvas.height = 480;
    this.ctx2d = this.canvas.getContext('2d')!;
  }

  start(videoElement: HTMLVideoElement) {
    console.log(`[GuardianAI] Starting agent for camera: ${this.camera.label}`);
    this.intervalId = setInterval(() => {
      this.tick(videoElement);
    }, LOOP_INTERVAL_MS);
  }

  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      console.log(`[GuardianAI] Agent stopped for camera: ${this.camera.label}`);
    }
  }

  private async tick(videoElement: HTMLVideoElement) {
    try {
      // ── Step 1: Capture frame ─────────────────────────────────────────────
      this.ctx2d.drawImage(videoElement, 0, 0, 640, 480);
      const frameData = this.ctx2d.getImageData(0, 0, 640, 480);
      const frameBase64 = this.canvas.toDataURL('image/jpeg', 0.8);

      // ── Step 2: YOLO Detection ────────────────────────────────────────────
      const { persons, objects } = await detectPersonsAndObjects(frameBase64);

      // ── Step 3: Scene Description (Moondream) ─────────────────────────────
      const sceneDescription = await describeScene(frameBase64);

      // ── Step 4: Threat Evaluation ─────────────────────────────────────────
      const detection = evaluateThreats(persons, objects);

      // ── Step 5: State Machine Transition ──────────────────────────────────
      const prevState = this.stateCtx.currentState;
      const nextState = transitionState(
        this.stateCtx,
        persons.length,
        detection.score
      );

      this.stateCtx = {
        currentState: nextState,
        threatScore: detection.score,
        framesSinceLastActivity: persons.length > 0 ? 0 : this.stateCtx.framesSinceLastActivity + 1,
        framesInCurrentState: nextState === prevState ? this.stateCtx.framesInCurrentState + 1 : 0,
      };

      if (nextState !== prevState) {
        this.callbacks.onStateChange(this.camera.id, nextState);
      }

      this.callbacks.onScoreUpdate(this.camera.id, detection.score);

      // ── Step 6: Build & emit frame analysis ───────────────────────────────
      const analysis: FrameAnalysis = {
        timestamp: Date.now(),
        cameraId: this.camera.id,
        persons,
        objects,
        sceneDescription,
      };
      this.callbacks.onAnalysis(this.camera.id, analysis);

      // ── Step 7: Fire alert if threshold met ───────────────────────────────
      if (
        detection.hasThreat &&
        shouldFireAlert(detection.score, this.lastAlertTime)
      ) {
        this.lastAlertTime = Date.now();

        // Call Claude to generate a plain-English security alert
        const aiSummary = await generateSecurityAlert({
          cameraLabel: this.camera.label,
          location: this.camera.location,
          threatType: detection.threatType,
          rawDescription: detection.rawDescription,
          sceneContext: sceneDescription,
          score: detection.score,
        });

        const event = buildThreatEvent(
          this.camera.id,
          this.camera.label,
          detection,
          aiSummary
        );

        this.callbacks.onThreat(event);
      }

    } catch (err) {
      console.error(`[GuardianAI] Agent loop error on ${this.camera.id}:`, err);
    }
  }
}

// ─── Multi-Camera Agent Manager ──────────────────────────────────────────────

export class AgentManager {
  private agents: Map<string, CameraAgent> = new Map();
  private callbacks: AgentLoopCallbacks;

  constructor(callbacks: AgentLoopCallbacks) {
    this.callbacks = callbacks;
  }

  addCamera(camera: Camera, videoElement: HTMLVideoElement) {
    const agent = new CameraAgent(camera, this.callbacks);
    this.agents.set(camera.id, agent);
    agent.start(videoElement);
  }

  removeCamera(cameraId: string) {
    const agent = this.agents.get(cameraId);
    if (agent) {
      agent.stop();
      this.agents.delete(cameraId);
    }
  }

  stopAll() {
    this.agents.forEach(agent => agent.stop());
    this.agents.clear();
  }
}
