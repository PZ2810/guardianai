import type { ThreatType } from '../types';

/**
 * Claude Security Alert Generator
 *
 * Uses Claude's native API to convert raw threat data into
 * clear, actionable plain-English security alerts.
 *
 * This is the LLM brain of GuardianAI — it explains *why*
 * something is a threat and what action to take.
 */

const ANTHROPIC_API_KEY = import.meta.env.VITE_ANTHROPIC_API_KEY;

export interface AlertContext {
  cameraLabel: string;
  location: string;
  threatType: ThreatType;
  rawDescription: string;
  sceneContext: string;
  score: number;
}

// ─── Real Claude API ──────────────────────────────────────────────────────────

async function callClaude(prompt: string): Promise<string> {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 200,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!response.ok) throw new Error(`Claude API error: ${response.status}`);
  const data = await response.json();
  return data.content?.[0]?.text || 'Alert generated.';
}

// ─── Mock Alerts ───────────────────────────────────────────────────────────────

const MOCK_ALERTS: Record<ThreatType, string[]> = {
  LOITERING: [
    'Individual has remained stationary at Camera 2 — entrance lobby for over 35 seconds. No apparent reason for extended stay. Recommend visual check.',
    'Person detected lingering near the main entrance for an unusual duration. Behavior is inconsistent with normal foot traffic. Security review suggested.',
  ],
  ABANDONED_OBJECT: [
    'A backpack has been left unattended near the entrance door for 28 seconds. Owner exited the frame. Treat as suspicious until confirmed safe.',
    'Unattended bag detected at Camera 3 — east corridor. Object was placed and owner walked away. Immediate inspection recommended.',
  ],
  RESTRICTED_ZONE: [
    'Unauthorized person detected in restricted zone at Camera 1. Access to this area requires clearance. Alert security team immediately.',
    'Individual has entered a restricted area without authorization. Contact on-site security.',
  ],
  CROWD_FORMING: [
    'Unusual gathering of 4+ persons detected at Camera 2. Formation is atypical for this area and time. Monitor for escalation.',
    'Crowd forming near exit — 5 individuals clustered in a confined space. Could indicate an incident in progress.',
  ],
  PERSON_FALL: [
    'URGENT: A person appears to have fallen at Camera 1 — main lobby. Possible medical emergency. Dispatch assistance immediately.',
    'CRITICAL: Individual detected in prone position at Camera 3. No movement detected. Emergency response recommended.',
  ],
  UNUSUAL_BEHAVIOR: [
    'Erratic or unusual movement pattern detected. Individual behavior does not match normal pedestrian flow. Monitoring for escalation.',
    'Suspicious behavior flagged at Camera 2. Recommend review of footage and visual verification.',
  ],
  FIRE_SMOKE: [
    'CRITICAL: Possible fire or smoke detected at Camera 4. Initiate emergency protocol immediately and notify fire services.',
    'URGENT: Visual anomaly consistent with smoke detected. Treat as fire emergency until confirmed otherwise.',
  ],
  MULTIPLE_PERSONS: [
    'Multiple persons detected simultaneously at Camera 2. Activity level elevated. Continuing to monitor.',
    'Increased foot traffic detected. No immediate threat identified, but monitoring closely.',
  ],
  UNKNOWN: [
    'Anomalous activity detected. Unable to classify threat type. Manual review recommended.',
    'Unusual pattern flagged by detection system. Security team should verify.',
  ],
};

// ─── Exported Alert Generator ─────────────────────────────────────────────────

export async function generateSecurityAlert(ctx: AlertContext): Promise<string> {
  if (ANTHROPIC_API_KEY) {
    const prompt = `You are GuardianAI, an autonomous security monitoring agent. Generate a concise, professional security alert in 2-3 sentences for a human security operator.

Camera: ${ctx.cameraLabel} (${ctx.location})
Threat Type: ${ctx.threatType}
Detection: ${ctx.rawDescription}
Scene Context: ${ctx.sceneContext}
Risk Score: ${ctx.score}/100

Write a clear, factual alert that explains what was detected, why it is concerning, and what action the operator should take. Be direct and professional. Do not use technical jargon.`;

    try {
      return await callClaude(prompt);
    } catch (err) {
      console.warn('[Claude] API failed, using mock alert:', err);
    }
  }

  // Mock fallback
  const alerts = MOCK_ALERTS[ctx.threatType] || MOCK_ALERTS.UNKNOWN;
  return alerts[Math.floor(Math.random() * alerts.length)];
}
