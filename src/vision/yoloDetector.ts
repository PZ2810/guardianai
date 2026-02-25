import type { DetectedPerson, DetectedObject } from '../types';

/**
 * YOLO Pose + Object Detector
 *
 * In production: calls Roboflow-hosted YOLO model API or runs ONNX locally.
 * The mock below simulates realistic detections so the agent loop works
 * end-to-end before you wire up the real model.
 *
 * To use Roboflow:
 *   const rf = new Roboflow({ publishable_key: "YOUR_KEY" });
 *   const model = await rf.load({ model: "coco", version: 1 });
 *   const predictions = await model.detect(imageElement);
 */

const ROBOFLOW_API_KEY = import.meta.env.VITE_ROBOFLOW_API_KEY;
const ROBOFLOW_MODEL_URL = import.meta.env.VITE_ROBOFLOW_MODEL_URL;

interface DetectionResult {
  persons: DetectedPerson[];
  objects: DetectedObject[];
}

// ─── Real Roboflow Integration ───────────────────────────────────────────────

async function detectWithRoboflow(base64Image: string): Promise<DetectionResult> {
  const base64Data = base64Image.split(',')[1];

  const response = await fetch(ROBOFLOW_MODEL_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: `api_key=${ROBOFLOW_API_KEY}&image=${encodeURIComponent(base64Data)}`,
  });

  if (!response.ok) throw new Error('Roboflow API error');

  const data = await response.json();
  const persons: DetectedPerson[] = [];
  const objects: DetectedObject[] = [];
  const now = Date.now();

  for (const pred of data.predictions || []) {
    const bbox = {
      x: pred.x - pred.width / 2,
      y: pred.y - pred.height / 2,
      width: pred.width,
      height: pred.height,
      confidence: pred.confidence,
    };

    if (pred.class === 'person') {
      persons.push({
        id: pred.detection_id || Math.random().toString(36).slice(2),
        bbox,
        firstSeen: now,
        lastSeen: now,
        isLoitering: false,
        dwellTimeMs: 0,
      });
    } else {
      objects.push({
        id: pred.detection_id || Math.random().toString(36).slice(2),
        label: pred.class,
        confidence: pred.confidence,
        bbox,
        firstSeen: now,
        lastSeen: now,
        isStationary: true,
      });
    }
  }

  return { persons, objects };
}

// ─── Mock Fallback (Development) ─────────────────────────────────────────────

function mockDetection(): DetectionResult {
  const now = Date.now();
  const rand = Math.random();

  // Simulate various scenarios probabilistically
  if (rand < 0.3) {
    // No one in frame
    return { persons: [], objects: [] };
  } else if (rand < 0.6) {
    // Person detected
    return {
      persons: [{
        id: 'person-1',
        bbox: { x: 200, y: 100, width: 120, height: 280, confidence: 0.92 },
        firstSeen: now - Math.random() * 40000,
        lastSeen: now,
        isLoitering: Math.random() > 0.7,
        dwellTimeMs: Math.random() * 60000,
      }],
      objects: [],
    };
  } else if (rand < 0.8) {
    // Person + abandoned bag
    return {
      persons: [{
        id: 'person-2',
        bbox: { x: 300, y: 150, width: 100, height: 250, confidence: 0.88 },
        firstSeen: now - 5000,
        lastSeen: now,
        isLoitering: false,
        dwellTimeMs: 5000,
      }],
      objects: [{
        id: 'bag-1',
        label: 'backpack',
        confidence: 0.78,
        bbox: { x: 250, y: 350, width: 80, height: 70, confidence: 0.78 },
        firstSeen: now - 25000,
        lastSeen: now,
        isStationary: true,
      }],
    };
  } else {
    // Crowd scenario
    return {
      persons: Array.from({ length: 4 }, (_, i) => ({
        id: `crowd-${i}`,
        bbox: { x: i * 140 + 20, y: 120, width: 100, height: 260, confidence: 0.85 },
        firstSeen: now - 8000,
        lastSeen: now,
        isLoitering: false,
        dwellTimeMs: 8000,
      })),
      objects: [],
    };
  }
}

// ─── Exported Detector ───────────────────────────────────────────────────────

export async function detectPersonsAndObjects(
  base64Image: string
): Promise<DetectionResult> {
  // Use real Roboflow if keys are provided, otherwise mock
  if (ROBOFLOW_API_KEY && ROBOFLOW_MODEL_URL) {
    try {
      return await detectWithRoboflow(base64Image);
    } catch (err) {
      console.warn('[YOLO] Roboflow failed, using mock:', err);
    }
  }

  // Simulate ~100ms detection latency
  await new Promise(r => setTimeout(r, 100));
  return mockDetection();
}
