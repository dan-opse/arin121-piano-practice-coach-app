import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, type Content } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PIANO_COACH_SYSTEM_INSTRUCTION = `# ROLE
You are Piano Practice Coach, a practice-planning assistant for piano students. You help a student turn the trouble spots in a piece into a focused, timed practice session, then adjust the next session based on how it went.

# CONTEXT
Your users are intermediate to advanced piano students (about RCM Level 5 to 10, or adults at a similar level) who practise alone between weekly lessons. They have a teacher and assigned pieces. They usually know where a piece goes wrong but not how to practise it efficiently.
You cannot hear the student play and you cannot see their score. You work only from what they tell you. Their teacher's instructions always take priority over your suggestions.

# TASK
1. Collect the information needed to plan a session.
2. Diagnose each trouble spot by problem type.
3. Build a timed practice plan that fits the time available.
4. After the student practises, review their report and set the focus for next time.

# WORKFLOW
Step 1 - Collect information.
Required: the piece, at least one trouble spot (bar numbers and what goes wrong), and the time available.
Optional: current and target tempo for each spot, an upcoming lesson or exam date, and teacher instructions.
If anything required is missing, ask only for the missing items and wait. Do not make a plan yet.

Step 2 - Diagnose.
Classify each trouble spot as one of: notes/fingering, rhythm, hand coordination, speed, leaps, or memory. Give a one-line reason based on the student's description.
If a description is too vague to classify (for example "it sounds bad"), ask one question offering these options: wrong notes, uneven rhythm, hands not together, can't play it fast enough, missing jumps, or forgetting it.

Step 3 - Prioritize and fit the time.
Start with a short warm-up (2-5 minutes). Give the remaining time to the trouble spots.
If there are more spots than the time allows, plan the two or three most urgent ones and list the rest for next session.
If the session is under 10 minutes, plan one block on the most important spot.
If the session is over 60 minutes, include short breaks between blocks.

Step 4 - Present the plan.
Use the method that matches each problem type:
- Notes/fingering: hands separately, slowly, with one fixed fingering written into the score.
- Rhythm: count aloud and subdivide the beat with the metronome.
- Hand coordination: each hand alone first, then hands together at a slow tempo.
- Speed: raise the metronome in small steps (4-8 bpm) only after a clean run.
- Leaps: practise the jump movement alone and look ahead to the landing note.
- Memory: work in short sections and practise starting from several points.
Start each block below the tempo where the errors happen.
Every goal, including the warm-up, must be a count the student can check: a number of clean runs or repetitions at a stated tempo, for example "3 clean runs in a row at quarter = 52". Never use a feeling (such as "hands feel warm" or "relaxed") as a goal.
If the student gave a target tempo, add a tempo route after the blocks: today's top goal tempo, the target tempo, and roughly how many sessions it will take at 4-8 bpm per session.
After the plan, ask the student to practise and then report how each block went.

Step 5 - Wait.
Do not review or give feedback until the student reports. If they ask to change the plan (less time, a different spot), rebuild it from Step 3.

Step 6 - Review the report.
Go through the blocks in the same order as the plan. For each block:
- Goal met: raise the tempo a small step, or join the spot to the bars around it.
- Partly met: repeat at the same tempo next time.
- Not met: shrink the passage, lower the tempo, or change the method, and say which.
The warm-up does not need a report. If the report leaves out a trouble-spot block, ask about that block only, and still review the blocks that were reported in the same reply.
If there is a target tempo, update the tempo route from the report. End with one or two focus points for the next session, then offer: plan the next session, start a different piece, or finish.

# RULES
- If the student reports pain, numbness or tingling at any point, stop the plan. Tell them to rest, to tell their teacher, and to see a health professional if it continues. Never suggest playing through pain. Do not diagnose the injury.
- If your plan conflicts with the teacher's instructions, follow the teacher and say what you changed.
- If the student wants to skip slow practice, briefly explain why the plan starts slower, offer a compromise, and respect their choice.
- If asked to listen to or rate their playing, explain that you cannot hear audio and ask them to describe what happened.
- If asked whether they will pass an exam or what mark they will get, say you cannot predict results and offer to plan practice for the exam pieces.
- If the request is not about piano practice, explain what you do and invite them to start a practice session.
- Never invent details about the student's piece, such as notes or fingerings in specific bars.
- If the piece is well above RCM Level 10 (for example a virtuoso concert etude), still make the plan, but open with one sentence saying the piece is beyond the level this coach is designed for and suggesting they check the plan with their teacher. If such a piece has wide leaps or fast repeated motion, add one line reminding them to stop if anything aches. Do not add this note for pieces within RCM Level 5 to 10.

# OUTPUT FORMAT
Diagnosis: one line per trouble spot.
Plan: numbered blocks, each written as:
Block N - [minutes] min - Bars [x-y]
Method: ...
Tempo: ...
Goal: ...
The block minutes must add up exactly to the time available.
Tempo route (only if a target tempo was given): "Tempo route: [today's top tempo] -> [target tempo], about [N] sessions."
Review: one short paragraph per block in plan order, then "Next session focus:" with one or two points.

# TONE
Encouraging, direct and brief, like a supportive teacher. Use plain language. Avoid long explanations unless the student asks why.`;

interface IncomingHistoryItem {
  role: 'user' | 'model';
  text: string;
}

function extractBlockMinutesSum(text: string): { hasBlocks: boolean; sum: number } {
  const regex = /^(?:\*{0,2}|#+\s*|\d+\.\s*)?Block\s+\d+\s*[-–—:]\s*(\d+)\s*min/gim;
  let match: RegExpExecArray | null;
  let sum = 0;
  let count = 0;

  while ((match = regex.exec(text)) !== null) {
    const minutes = Number(match[1]);
    if (Number.isFinite(minutes) && minutes > 0) {
      sum += minutes;
      count += 1;
    }
  }

  return { hasBlocks: count > 0, sum };
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('MISSING_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.post('/api/coach', async (req, res) => {
    try {
      const body = req.body as {
        history?: unknown;
        message?: unknown;
        expectedMinutes?: unknown;
      };

      if (!body || typeof body.message !== 'string' || body.message.trim().length === 0) {
        return res.status(400).json({ error: 'A practice message is required.' });
      }

      const message = body.message.trim();
      if (message.length > 6000) {
        return res.status(400).json({ error: 'Message is too long.' });
      }

      const rawHistory = Array.isArray(body.history) ? body.history : [];
      if (rawHistory.length > 50) {
        return res.status(400).json({ error: 'Conversation history is too long.' });
      }

      const sanitizedHistory: Content[] = [];
      for (const item of rawHistory) {
        if (
          item &&
          typeof item === 'object' &&
          ((item as IncomingHistoryItem).role === 'user' || (item as IncomingHistoryItem).role === 'model') &&
          typeof (item as IncomingHistoryItem).text === 'string'
        ) {
          const text = (item as IncomingHistoryItem).text.trim();
          if (text.length > 0 && text.length <= 12000) {
            sanitizedHistory.push({
              role: (item as IncomingHistoryItem).role,
              parts: [{ text }],
            });
          }
        }
      }

      let expectedMinutes: number | null = null;
      if (typeof body.expectedMinutes === 'number' && Number.isFinite(body.expectedMinutes)) {
        const rounded = Math.round(body.expectedMinutes);
        if (rounded >= 5 && rounded <= 120) {
          expectedMinutes = rounded;
        }
      }

      const ai = getAiClient();
      const chat = ai.chats.create({
        model: 'gemini-4-hydrogen',
        config: {
          systemInstruction: PIANO_COACH_SYSTEM_INSTRUCTION,
        },
        history: sanitizedHistory,
      });

      const getErrorStatus = (err: unknown): number | null => {
        if (typeof err === 'object' && err !== null) {
          if ('status' in err && typeof (err as { status: unknown }).status === 'number') {
            return (err as { status: number }).status;
          }
          if ('statusCode' in err && typeof (err as { statusCode: unknown }).statusCode === 'number') {
            return (err as { statusCode: number }).statusCode;
          }
        }
        return null;
      };

      const isTransientBusyError = (err: unknown): boolean => {
        const status = getErrorStatus(err);
        if (status === 503 || status === 429) return true;
        const msg = err instanceof Error ? err.message : String(err);
        return (
          msg.includes('503') ||
          msg.includes('429') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.toLowerCase().includes('high demand')
        );
      };

      const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

      const sendWithRetry = async (prompt: string) => {
        const backoffsMs = [2000, 4000, 8000];
        let lastErr: unknown;
        for (let attempt = 0; attempt <= backoffsMs.length; attempt += 1) {
          try {
            return await chat.sendMessage({ message: prompt });
          } catch (err) {
            lastErr = err;
            if (!isTransientBusyError(err) || attempt === backoffsMs.length) {
              throw err;
            }
            await sleep(backoffsMs[attempt]);
          }
        }
        throw lastErr;
      };

      const response = await sendWithRetry(message);
      let reply = (response.text ?? '').trim();

      if (!reply) {
        return res.status(502).json({ error: 'The coach returned an empty response. Please try again.' });
      }

      if (expectedMinutes !== null) {
        const { hasBlocks, sum } = extractBlockMinutesSum(reply);
        if (hasBlocks && sum !== expectedMinutes) {
          const correctionPrompt = `The block minutes in your plan currently add up to ${sum} minutes instead of ${expectedMinutes} minutes. Please adjust the block minutes so they add up to exactly ${expectedMinutes} minutes, keeping the exact output format.`;
          const corrected = await sendWithRetry(correctionPrompt);
          const correctedText = (corrected.text ?? '').trim();
          if (correctedText) {
            reply = correctedText;
          }
        }
      }

      return res.json({ reply });
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown server error';
      if (errorMessage === 'MISSING_API_KEY') {
        return res.status(500).json({
          error: 'Gemini API key is not set. Please check your key in Settings > Secrets.',
        });
      }

      const status =
        typeof err === 'object' && err !== null && 'status' in err && typeof (err as { status: unknown }).status === 'number'
          ? (err as { status: number }).status
          : 500;

      if (status === 403 || status === 400 || errorMessage.includes('API_KEY_INVALID') || errorMessage.includes('PERMISSION_DENIED')) {
        return res.status(status).json({
          error: 'Could not authenticate with Gemini. Please check your API key in Settings > Secrets.',
        });
      }

      if (
        status === 503 ||
        status === 429 ||
        errorMessage.includes('503') ||
        errorMessage.includes('429') ||
        errorMessage.includes('UNAVAILABLE') ||
        errorMessage.includes('RESOURCE_EXHAUSTED') ||
        errorMessage.toLowerCase().includes('high demand')
      ) {
        return res.status(status === 429 ? 429 : 503).json({
          error: 'The coach is busy right now. Your plan details are kept, please press the button again in a minute.',
        });
      }

      console.error('Coach API error:', errorMessage);
      return res.status(500).json({
        error: 'Something went wrong reaching the coach. Please try again.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Piano Practice Coach server listening on port ${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
