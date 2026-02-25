import type { ThreatType } from '../types';

/**
 * Gemini Vision Alert Generator
 * FREE tier: 15 requests/minute — aistudio.google.com
 */

const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY;
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`;
export interface AlertContext {
  cameraLabel: string;
  location: string;
  threatType: ThreatType;
  rawDescription: string;
  sceneContext: string;
  score: number;
  frameBase64?: string;
}

// ─── Gemini API ───────────────────────────────────────────────────────────────

async function callGemini(ctx: AlertContext): Promise<string> {
  const parts: object[] = [];

  // Send actual camera frame if available (Gemini Vision)
  if (ctx.frameBase64) {
    parts.push({
      inline_data: {
        mime_type: 'image/jpeg',
        data: ctx.frameBase64.split(',')[1],
      },
    });
  }

  parts.push({
    text: `You are GuardianAI, an autonomous security monitoring agent.
Generate a concise professional security alert in 2-3 sentences for a human operator.

Camera: ${ctx.cameraLabel} (${ctx.location})
Threat: ${ctx.threatType.replace('_', ' ')}
Detection: ${ctx.rawDescription}
Scene: ${ctx.sceneContext}
Risk Score: ${ctx.score}/100

Explain what was detected, why it is concerning, and what action to take. Be direct. No jargon.`,
  });

  const response = await fetch(GEMINI_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: { maxOutputTokens: 200, temperature: 0.3 },
    }),
  });

  if (!response.ok) throw new Error(`Gemini error: ${response.status}`);
  const data = await response.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text || 'Alert generated.';
}

// ─── Mock Alerts (Fallback when no API key) ───────────────────────────────────

const MOCK_ALERTS: Record<ThreatType, string[]> = {
  LOITERING: [
    'Individual has remained stationary at the entrance for over 35 seconds. No apparent reason for extended stay. Recommend visual check.',
    'Person detected lingering near the main entrance for an unusual duration. Security review suggested.',
  ],
  ABANDONED_OBJECT: [
    'A backpack has been left unattended near the entrance for 28 seconds. Owner exited the frame. Treat as suspicious until confirmed safe.',
    'Unattended bag detected. Object placed and owner walked away. Immediate inspection recommended.',
  ],
  RESTRICTED_ZONE: [
    'Unauthorized person detected in restricted zone. Clearance required. Alert security team immediately.',
    'Individual entered restricted area without authorization. Contact on-site security.',
  ],
  CROWD_FORMING: [
    'Unusual gathering of 4+ persons detected. Atypical for this area and time. Monitor for escalation.',
    'Crowd forming near exit — individuals clustered in confined space. Could indicate an incident.',
  ],
  PERSON_FALL: [
    'URGENT: Person appears to have fallen. Possible medical emergency. Dispatch assistance immediately.',
    'CRITICAL: Individual detected in prone position. No movement detected. Emergency response recommended.',
  ],
  UNUSUAL_BEHAVIOR: [
    'Erratic movement detected. Behavior does not match normal pedestrian flow. Monitoring for escalation.',
    'Suspicious behavior flagged. Recommend review and visual verification.',
  ],
  FIRE_SMOKE: [
    'CRITICAL: Possible fire or smoke detected. Initiate emergency protocol and notify fire services.',
    'URGENT: Visual anomaly consistent with smoke. Treat as fire emergency until confirmed otherwise.',
  ],
  MULTIPLE_PERSONS: [
    'Multiple persons detected simultaneously. Activity level elevated. Continuing to monitor.',
    'Increased foot traffic detected. No immediate threat identified, monitoring closely.',
  ],
  UNKNOWN: [
    'Anomalous activity detected. Unable to classify threat type. Manual review recommended.',
    'Unusual pattern flagged. Security team should verify.',
  ],
};

// ─── Exported Function ────────────────────────────────────────────────────────

export async function generateSecurityAlert(ctx: AlertContext): Promise<string> {
  if (GEMINI_API_KEY) {
    try {
      return await callGemini(ctx);
    } catch (err) {
      console.warn('[Gemini] API failed, using mock alert:', err);
    }
  }

  const alerts = MOCK_ALERTS[ctx.threatType] || MOCK_ALERTS.UNKNOWN;
  return alerts[Math.floor(Math.random() * alerts.length)];
}