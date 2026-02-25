/**
 * Moondream Scene Understanding
 *
 * Moondream is a lightweight vision-language model that describes
 * what it sees in natural language. Perfect for giving the Claude
 * agent rich context about the scene.
 *
 * Docs: https://moondream.ai/
 * API: POST https://api.moondream.ai/v1/query
 */

const MOONDREAM_API_KEY = import.meta.env.VITE_MOONDREAM_API_KEY;

const MOCK_DESCRIPTIONS = [
  'A person is standing near the entrance door, appearing to be waiting. The area is otherwise clear.',
  'The lobby area is empty. Overhead lights are on. No unusual activity detected.',
  'Two individuals are conversing near the reception desk. A bag is visible on the floor nearby.',
  'A person appears to have placed a backpack on the ground and walked away. The bag remains unattended.',
  'Several people are gathered near the exit. One person is crouching down near the floor.',
  'The corridor is empty. Motion near the camera suggests movement from the left side of the frame.',
  'A single individual is pacing back and forth in front of the entrance. They have been in the same area for an extended period.',
];

// ─── Real Moondream API ───────────────────────────────────────────────────────

async function queryMoondream(base64Image: string): Promise<string> {
  const base64Data = base64Image.split(',')[1];

  const response = await fetch('https://api.moondream.ai/v1/query', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Moondream-Auth': MOONDREAM_API_KEY,
    },
    body: JSON.stringify({
      image_url: `data:image/jpeg;base64,${base64Data}`,
      question: 'Describe what you see in this security camera frame. Focus on: people present, their behavior, any objects left unattended, and anything unusual.',
      stream: false,
    }),
  });

  if (!response.ok) throw new Error(`Moondream API error: ${response.status}`);
  const data = await response.json();
  return data.answer || 'Scene analysis unavailable.';
}

// ─── Exported Scene Describer ─────────────────────────────────────────────────

export async function describeScene(base64Image: string): Promise<string> {
  if (MOONDREAM_API_KEY) {
    try {
      return await queryMoondream(base64Image);
    } catch (err) {
      console.warn('[Moondream] API failed, using mock:', err);
    }
  }

  // Mock: pick a description based on time to vary output
  await new Promise(r => setTimeout(r, 80));
  const idx = Math.floor(Date.now() / 3000) % MOCK_DESCRIPTIONS.length;
  return MOCK_DESCRIPTIONS[idx];
}
