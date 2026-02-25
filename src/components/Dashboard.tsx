import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useGuardianStore } from '../hooks/useStore';
import { AgentManager } from '../agent/agentLoop';
import type { Camera, ThreatEvent, FrameAnalysis } from '../types';
import { stateColor } from '../agent/stateMachine';
import { formatDistanceToNow } from 'date-fns';

// ─── Threat Badge ─────────────────────────────────────────────────────────────

const THREAT_COLORS = {
  none: '#4ade80',
  low: '#facc15',
  medium: '#f97316',
  high: '#ef4444',
  critical: '#dc2626',
};

function ThreatBadge({ level, score }: { level: string; score: number }) {
  const color = THREAT_COLORS[level as keyof typeof THREAT_COLORS] || '#6b7280';
  return (
    <span style={{
      background: `${color}22`,
      border: `1px solid ${color}`,
      color,
      padding: '2px 10px',
      borderRadius: 4,
      fontSize: 11,
      fontWeight: 700,
      letterSpacing: 1,
      textTransform: 'uppercase' as const,
    }}>
      {level} · {score}
    </span>
  );
}

// ─── Alert Card ───────────────────────────────────────────────────────────────

function AlertCard({ threat, onResolve }: { threat: ThreatEvent; onResolve: (id: string) => void }) {
  return (
    <div style={{
      borderLeft: `3px solid ${THREAT_COLORS[threat.level] || '#6b7280'}`,
      background: threat.resolved ? '#0f172a' : '#111827',
      padding: '12px 16px',
      marginBottom: 8,
      borderRadius: '0 6px 6px 0',
      opacity: threat.resolved ? 0.5 : 1,
      transition: 'opacity 0.3s',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <ThreatBadge level={threat.level} score={threat.score} />
            <span style={{ color: '#6b7280', fontSize: 11 }}>
              {threat.cameraLabel} · {formatDistanceToNow(threat.timestamp, { addSuffix: true })}
            </span>
          </div>
          <p style={{ color: '#e2e8f0', fontSize: 13, lineHeight: 1.5, margin: 0 }}>
            {threat.aiSummary}
          </p>
          <p style={{ color: '#475569', fontSize: 11, marginTop: 4 }}>
            {threat.type.replace('_', ' ')} · Detection confidence score: {threat.score}/100
          </p>
        </div>
        {!threat.resolved && (
          <button
            onClick={() => onResolve(threat.id)}
            style={{
              background: 'transparent',
              border: '1px solid #374151',
              color: '#9ca3af',
              padding: '4px 10px',
              borderRadius: 4,
              cursor: 'pointer',
              fontSize: 11,
              whiteSpace: 'nowrap' as const,
            }}
          >
            RESOLVE
          </button>
        )}
      </div>
    </div>
  );
}

// ─── Camera Feed Card ─────────────────────────────────────────────────────────

function CameraCard({ camera, isSelected, onClick }: {
  camera: Camera;
  isSelected: boolean;
  onClick: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const agentRef = useRef<AgentManager | null>(null);
  const {
    addThreat, setAnalysis, updateCameraState, incrementAlert, isSoundEnabled
  } = useGuardianStore();

  useEffect(() => {
    // Start webcam stream
    navigator.mediaDevices.getUserMedia({ video: true }).then((stream) => {
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();

        // Start agent after video is ready
        videoRef.current.onloadedmetadata = () => {
          const manager = new AgentManager({
            onAnalysis: (cameraId, analysis: FrameAnalysis) => {
              setAnalysis(cameraId, analysis);
            },
            onThreat: (event: ThreatEvent) => {
              addThreat(event);
              incrementAlert(event.level === 'critical');
              if (isSoundEnabled && event.level !== 'none' && event.level !== 'low') {
                playAlertSound(event.level);
              }
            },
            onStateChange: (cameraId, state) => {
              updateCameraState(cameraId, { agentState: state });
            },
            onScoreUpdate: (cameraId, score) => {
              updateCameraState(cameraId, { currentThreatScore: score });
            },
          });

          manager.addCamera(camera, videoRef.current!);
          agentRef.current = manager;
        };
      }
    }).catch(err => {
      console.warn('Camera access denied:', err);
    });

    return () => {
      agentRef.current?.stopAll();
      if (videoRef.current?.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach(t => t.stop());
      }
    };
  }, [camera.id]);

  const stateCol = stateColor(camera.agentState);

  return (
    <div
      onClick={onClick}
      style={{
        background: '#0f172a',
        border: `1px solid ${isSelected ? '#3b82f6' : '#1e293b'}`,
        borderRadius: 8,
        overflow: 'hidden',
        cursor: 'pointer',
        transition: 'border-color 0.2s',
        position: 'relative',
      }}
    >
      {/* Video */}
      <div style={{ position: 'relative', background: '#020617', aspectRatio: '16/9' }}>
        <video
          ref={videoRef}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          muted
          playsInline
        />
        {/* HUD Overlay */}
        <div style={{
          position: 'absolute', inset: 0, pointerEvents: 'none',
          background: 'linear-gradient(to bottom, rgba(0,0,0,0.4) 0%, transparent 40%, transparent 60%, rgba(0,0,0,0.7) 100%)',
        }}>
          {/* Top bar */}
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 10px', alignItems: 'center' }}>
            <span style={{ color: '#ef4444', fontSize: 9, fontWeight: 700, letterSpacing: 2 }}>● REC</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div style={{ width: 6, height: 6, borderRadius: '50%', background: stateCol }} />
              <span style={{ color: '#e2e8f0', fontSize: 9, letterSpacing: 1 }}>{camera.agentState}</span>
            </div>
          </div>
          {/* Bottom bar */}
          <div style={{ position: 'absolute', bottom: 8, left: 10, right: 10, display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: '#e2e8f0', fontSize: 10, fontFamily: 'monospace' }}>{camera.label}</span>
            <span style={{ color: stateCol, fontSize: 10, fontFamily: 'monospace' }}>
              RISK: {camera.currentThreatScore || 0}
            </span>
          </div>
        </div>

        {/* Critical pulse */}
        {camera.currentThreatScore >= 75 && (
          <div style={{
            position: 'absolute', inset: 0,
            border: '2px solid #ef4444',
            animation: 'pulse 1s infinite',
            borderRadius: 8,
            pointerEvents: 'none',
          }} />
        )}
      </div>

      {/* Info bar */}
      <div style={{ padding: '8px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ color: '#94a3b8', fontSize: 11 }}>{camera.location}</span>
        <span style={{ color: '#475569', fontSize: 10 }}>AI AGENT ACTIVE</span>
      </div>
    </div>
  );
}

// ─── Audio Alert ──────────────────────────────────────────────────────────────

function playAlertSound(level: string) {
  const ctx = new AudioContext();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.frequency.value = level === 'critical' ? 880 : 660;
  osc.type = 'square';
  gain.gain.setValueAtTime(0.1, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
  osc.start();
  osc.stop(ctx.currentTime + 0.3);
}

// ─── Main Dashboard ───────────────────────────────────────────────────────────

export default function Dashboard() {
  const {
    cameras, threats, session, selectedCameraId,
    setSelectedCamera, resolveThreat, addCamera, isSoundEnabled, toggleSound
  } = useGuardianStore();

  const unresolvedThreats = threats.filter(t => !t.resolved);
  const criticalCount = unresolvedThreats.filter(t => t.level === 'critical').length;

  // Add demo cameras on mount
  useEffect(() => {

    
    if (cameras.length > 0) return;

    const demoCameras: Camera[] = [
      { id: 'cam-1', label: 'CAM 01', location: 'Main Entrance', isActive: true, agentState: 'IDLE', currentThreatScore: 0 },
      { id: 'cam-2', label: 'CAM 02', location: 'East Corridor', isActive: true, agentState: 'IDLE', currentThreatScore: 0 },
      { id: 'cam-3', label: 'CAM 03', location: 'Parking Lot', isActive: true, agentState: 'IDLE', currentThreatScore: 0 },
      { id: 'cam-4', label: 'CAM 04', location: 'Server Room', isActive: true, agentState: 'IDLE', currentThreatScore: 0 },
    ];
    demoCameras.forEach(c => addCamera(c));
  }, []);

  return (
    <div style={{
      minHeight: '100vh',
      background: '#020617',
      color: '#e2e8f0',
      fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
      display: 'grid',
      gridTemplateRows: 'auto 1fr',
    }}>

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <header style={{
        background: '#0f172a',
        borderBottom: '1px solid #1e293b',
        padding: '0 24px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        height: 56,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#ef4444', boxShadow: '0 0 8px #ef4444' }} />
            <span style={{ fontSize: 14, fontWeight: 700, letterSpacing: 3, color: '#f8fafc' }}>GUARDIAN<span style={{ color: '#ef4444' }}>AI</span></span>
          </div>
          <span style={{ color: '#334155', fontSize: 11 }}>|</span>
          <span style={{ color: '#64748b', fontSize: 11, letterSpacing: 1 }}>AUTONOMOUS SECURITY VISION AGENT</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          {criticalCount > 0 && (
            <div style={{
              background: '#ef444422',
              border: '1px solid #ef4444',
              color: '#ef4444',
              padding: '4px 12px',
              borderRadius: 4,
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: 1,
              animation: 'pulse 1s infinite',
            }}>
              ⚠ {criticalCount} CRITICAL
            </div>
          )}

          <div style={{ display: 'flex', gap: 24, fontSize: 11, color: '#64748b' }}>
            <span>CAMERAS: <span style={{ color: '#22c55e' }}>{cameras.length}</span></span>
            <span>ACTIVE ALERTS: <span style={{ color: unresolvedThreats.length > 0 ? '#f97316' : '#22c55e' }}>{unresolvedThreats.length}</span></span>
            <span>SESSION: <span style={{ color: '#94a3b8' }}>{Math.floor((Date.now() - session.startTime) / 60000)}m</span></span>
          </div>

          <button
            onClick={toggleSound}
            style={{
              background: isSoundEnabled ? '#1e293b' : 'transparent',
              border: '1px solid #334155',
              color: isSoundEnabled ? '#94a3b8' : '#475569',
              padding: '4px 10px',
              borderRadius: 4,
              cursor: 'pointer',
              fontSize: 11,
            }}
          >
            {isSoundEnabled ? '🔊 SOUND' : '🔇 MUTED'}
          </button>
        </div>
      </header>

      {/* ── Main Content ────────────────────────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 360px', height: 'calc(100vh - 56px)' }}>

        {/* Camera Grid */}
        <div style={{ padding: 20, overflow: 'auto' }}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, 1fr)',
            gap: 16,
          }}>
            {cameras.map(camera => (
              <CameraCard
                key={camera.id}
                camera={camera}
                isSelected={selectedCameraId === camera.id}
                onClick={() => setSelectedCamera(camera.id === selectedCameraId ? null : camera.id)}
              />
            ))}
          </div>

          {/* Session Stats */}
          <div style={{
            marginTop: 20,
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 12,
          }}>
            {[
              { label: 'TOTAL ALERTS', value: session.totalAlertsGenerated, color: '#94a3b8' },
              { label: 'CRITICAL', value: session.criticalAlerts, color: '#ef4444' },
              { label: 'RESOLVED', value: session.resolvedAlerts, color: '#22c55e' },
              { label: 'CAMERAS ONLINE', value: cameras.length, color: '#3b82f6' },
            ].map(stat => (
              <div key={stat.label} style={{
                background: '#0f172a',
                border: '1px solid #1e293b',
                borderRadius: 8,
                padding: '14px 16px',
              }}>
                <div style={{ fontSize: 22, fontWeight: 700, color: stat.color }}>{stat.value}</div>
                <div style={{ fontSize: 10, color: '#475569', letterSpacing: 1, marginTop: 4 }}>{stat.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Alert Panel */}
        <div style={{
          borderLeft: '1px solid #1e293b',
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          overflow: 'hidden',
        }}>
          <div style={{
            padding: '14px 16px',
            borderBottom: '1px solid #1e293b',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: 2, color: '#94a3b8' }}>THREAT FEED</span>
            <span style={{ fontSize: 10, color: '#475569' }}>{threats.length} EVENTS</span>
          </div>

          <div style={{ flex: 1, overflow: 'auto', padding: 12 }}>
            {threats.length === 0 ? (
              <div style={{ textAlign: 'center', color: '#334155', padding: 40, fontSize: 12 }}>
                <div style={{ fontSize: 24, marginBottom: 8 }}>🛡</div>
                All clear. Agent is watching.
              </div>
            ) : (
              threats.map(threat => (
                <AlertCard key={threat.id} threat={threat} onResolve={resolveThreat} />
              ))
            )}
          </div>
        </div>
      </div>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.4; }
        }
        * { box-sizing: border-box; margin: 0; padding: 0; }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: #0f172a; }
        ::-webkit-scrollbar-thumb { background: #334155; border-radius: 2px; }
      `}</style>
    </div>
  );
}
