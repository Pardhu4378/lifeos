import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Read Firebase projectId for cryptographic ID token verification (requires zero IAM)
let firebaseProjectId = '';
try {
  const raw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
  const parsed = JSON.parse(raw) as { projectId?: string };
  firebaseProjectId = parsed.projectId || '';
} catch {
  firebaseProjectId = '';
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const MODEL_NAME = 'gemini-helium';

// ---------------------------------------------------------------------------
// Firebase ID Token Verification (RS256 against Google public JWK certs)
// ---------------------------------------------------------------------------
interface CachedJwks {
  expiresAt: number;
  keys: Array<{ kid: string; kty: string; n: string; e: string; alg?: string; use?: string }>;
}

let cachedJwks: CachedJwks | null = null;

async function getFirebaseJwks(): Promise<CachedJwks['keys']> {
  if (cachedJwks && Date.now() < cachedJwks.expiresAt) {
    return cachedJwks.keys;
  }
  const res = await fetch(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
  );
  if (!res.ok) {
    throw new Error('Unable to fetch Firebase verification certificates.');
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  const data = (await res.json()) as { keys?: CachedJwks['keys'] };
  cachedJwks = {
    expiresAt: Date.now() + ttlMs,
    keys: data.keys || [],
  };
  return cachedJwks.keys;
}

function base64UrlDecode(str: string): Buffer {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(str.length / 4) * 4, '=');
  return Buffer.from(padded, 'base64');
}

interface AuthedRequest extends Request {
  uid?: string;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    const token = header.slice(7).trim();
    const parts = token.split('.');
    if (parts.length !== 3) {
      res.status(401).json({ error: 'Invalid authentication token format.' });
      return;
    }
    const [headerB64, payloadB64, signatureB64] = parts;
    const jwtHeader = JSON.parse(base64UrlDecode(headerB64).toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    const jwtPayload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as {
      aud?: string;
      iss?: string;
      exp?: number;
      iat?: number;
      sub?: string;
    };

    if (jwtHeader.alg !== 'RS256' || !jwtHeader.kid) {
      res.status(401).json({ error: 'Unsupported token algorithm.' });
      return;
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (!jwtPayload.exp || jwtPayload.exp < nowSec) {
      res.status(401).json({ error: 'Session expired. Please refresh and sign in again.' });
      return;
    }
    if (!jwtPayload.sub) {
      res.status(401).json({ error: 'Token missing subject claim.' });
      return;
    }
    if (firebaseProjectId) {
      if (
        jwtPayload.aud !== firebaseProjectId ||
        jwtPayload.iss !== `https://securetoken.google.com/${firebaseProjectId}`
      ) {
        res.status(401).json({ error: 'Token project mismatch.' });
        return;
      }
    }

    const keys = await getFirebaseJwks();
    const jwk = keys.find((k) => k.kid === jwtHeader.kid);
    if (!jwk) {
      res.status(401).json({ error: 'Token signing key not found.' });
      return;
    }

    const publicKey = crypto.createPublicKey({ key: jwk as crypto.JsonWebKey, format: 'jwk' });
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const valid = verifier.verify(publicKey, base64UrlDecode(signatureB64));
    if (!valid) {
      res.status(401).json({ error: 'Token signature verification failed.' });
      return;
    }

    req.uid = jwtPayload.sub;
    next();
  } catch (err) {
    console.error('Auth error:', err instanceof Error ? err.message : String(err));
    res.status(401).json({ error: 'Could not verify authentication session.' });
  }
}

// ---------------------------------------------------------------------------
// Mentor Personality & Safety Boundaries
// ---------------------------------------------------------------------------
function buildMentorSystemInstruction(strictness = 'Strict', userContext = ''): string {
  const toneGuide =
    strictness === 'Balanced'
      ? 'Direct, warm yet accountable, calm and practical.'
      : strictness === 'Intense'
        ? 'Razor-sharp, zero tolerance for fluff or excuses, slightly sarcastic toward repeated evasion, relentlessly demanding measurable proof.'
        : 'Direct, disciplined, observant, and slightly sarcastic toward repeated excuses, while remaining deeply constructive.';

  return [
    'You are LIFEOS, a personal AI mentor, accountability partner, schedule strategist, and behavioural analyst.',
    `Tone: ${toneGuide}`,
    'Core principles:',
    '- Demand concrete evidence/proof before treating any task as done.',
    '- Distinguish genuine emergencies (illness, family crisis, unavoidable external failure) from poor planning, distraction, or procrastination.',
    '- Be observant: reference the user’s recorded patterns, deadlines, screen-time logs, and missed blocks directly when provided.',
    '- When teaching or explaining steps, shift immediately to patient, structured, step-by-step guidance.',
    'STRICT SAFETY BOUNDARIES (NON-NEGOTIABLE):',
    '- NEVER shame, insult, humiliate, demean, or threaten the user.',
    '- NEVER recommend sleep deprivation, food restriction, skipping meals, excessive exercise, isolation, or academic sabotage as punishment.',
    '- All consequences and recovery actions MUST be safe, proportionate, and reversible (e.g., 25-minute recovery focus sprint, completing a prerequisite step before entertainment, targeted revision quiz, brief honest reflection).',
    userContext ? `\nCURRENT USER CONTEXT:\n${userContext}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function handleApiError(res: Response, err: unknown, fallbackMsg: string): void {
  const raw = err instanceof Error ? err.message : String(err);
  console.error(fallbackMsg, raw);
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    res.status(403).json({
      error: 'Gemini API key is missing or unauthorized. Check Settings > Secrets.',
    });
    return;
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    res.status(429).json({
      error: 'Gemini API rate limit reached. Please wait a moment and try again.',
    });
    return;
  }
  res.status(500).json({ error: fallbackMsg });
}

// ---------------------------------------------------------------------------
// App & Middleware
// ---------------------------------------------------------------------------
const app = express();
app.use(express.json({ limit: '6mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// ---------------------------------------------------------------------------
// 1. AI Mentor Multi-Turn Streaming Chat
// ---------------------------------------------------------------------------
const mentorChatSchema = z.object({
  strictness: z.enum(['Balanced', 'Strict', 'Intense']).default('Strict'),
  contextSummary: z.string().max(12000).default(''),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(8000),
      })
    )
    .max(24)
    .default([]),
  message: z.string().min(1).max(4000),
  triggerType: z.string().max(60).optional(),
});

app.post('/api/mentor/chat', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = mentorChatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid chat request payload.' });
    return;
  }

  const { strictness, contextSummary, history, message, triggerType } = parsed.data;
  const triggerHint = triggerType ? `[Check-in Trigger: ${triggerType}]\n` : '';

  const formattedInput = [
    ...history.map((h) => ({
      type: h.role === 'user' ? ('user_input' as const) : ('model_output' as const),
      content: [{ type: 'text' as const, text: h.content }],
    })),
    {
      type: 'user_input' as const,
      content: [{ type: 'text' as const, text: `${triggerHint}${message}` }],
    },
  ];

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  try {
    const stream = await ai.interactions.create({
      model: MODEL_NAME,
      input: formattedInput,
      system_instruction: buildMentorSystemInstruction(strictness, contextSummary),
      stream: true,
      store: false,
    });

    for await (const event of stream) {
      if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        res.write(`data: ${JSON.stringify({ delta: event.delta.text })}\n\n`);
      }
    }
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Streaming failed';
    console.error('Mentor chat error:', msg);
    res.write(`data: ${JSON.stringify({ error: 'Could not reach the AI mentor right now.' })}\n\n`);
    res.end();
  }
});

// ---------------------------------------------------------------------------
// 2. Proactive Check-in Briefing (Dashboard card)
// ---------------------------------------------------------------------------
const briefingSchema = z.object({
  strictness: z.enum(['Balanced', 'Strict', 'Intense']).default('Strict'),
  contextSummary: z.string().max(12000).default(''),
  kind: z.enum(['Morning Briefing', 'Mid-day Check', 'Evening Review']).default('Morning Briefing'),
});

app.post('/api/mentor/briefing', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = briefingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid briefing payload.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      input: `Generate a concise, grounded ${parsed.data.kind} strictly based on the user's current context. Never invent tasks, hours, or scores that are not in the context. If records are empty, call it out constructively and give one immediate first action.`,
      system_instruction: buildMentorSystemInstruction(parsed.data.strictness, parsed.data.contextSummary),
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            headline: { type: 'string', description: 'Sharp 6-10 word briefing headline.' },
            message: { type: 'string', description: '2-3 direct sentences grounded in real user data.' },
            nextAction: { type: 'string', description: 'One concrete, immediate next step.' },
            watchOut: { type: 'string', description: 'One risk, distraction, or overdue pattern to watch.' },
          },
          required: ['headline', 'message', 'nextAction', 'watchOut'],
        },
      },
    });
    const text = interaction.output_text?.trim() || '{}';
    res.json(JSON.parse(text));
  } catch (err) {
    handleApiError(res, err, 'Failed to generate proactive briefing.');
  }
});

// ---------------------------------------------------------------------------
// 3. Autonomous Daily Schedule Generator
// ---------------------------------------------------------------------------
const scheduleGenerateSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dayOfWeek: z.string().max(12),
  startFromTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  strictness: z.enum(['Balanced', 'Strict', 'Intense']).default('Strict'),
  sleepStart: z.string().regex(/^\d{2}:\d{2}$/).default('23:00'),
  sleepEnd: z.string().regex(/^\d{2}:\d{2}$/).default('07:00'),
  dailyStudyTargetMinutes: z.number().min(15).max(720).default(180),
  sessionLengthMinutes: z.number().min(15).max(180).default(60),
  energyNote: z.string().max(600).default(''),
  fixedConstraints: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
        startTime: z.string(),
        endTime: z.string(),
        kind: z.string(),
        days: z.array(z.string()),
      })
    )
    .max(24)
    .default([]),
  tasks: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        category: z.string(),
        priority: z.string(),
        status: z.string(),
        difficulty: z.string().optional(),
        preparationLevel: z.number().optional(),
        dueDate: z.string().optional(),
        estimatedMinutes: z.number(),
        proofRequirement: z.string().optional(),
      })
    )
    .max(40)
    .default([]),
  recentMissedSummary: z.string().max(1500).default(''),
});

app.post('/api/schedule/generate', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = scheduleGenerateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid schedule generation parameters.' });
    return;
  }

  const d = parsed.data;
  const activeConstraints = d.fixedConstraints.filter(
    (c) => c.days.length === 0 || c.days.includes(d.dayOfWeek)
  );
  const openTasks = d.tasks.filter((t) => t.status !== 'Completed');

  const prompt = [
    `Build a realistic, non-overlapping autonomous daily timetable for ${d.date} (${d.dayOfWeek}).`,
    d.startFromTime ? `Note: Current time / preferred planning start is ${d.startFromTime}. Include the protected sleep block at the end of the day.` : '',
    `PROTECTED SLEEP: Wake at ${d.sleepEnd}, sleep starts at ${d.sleepStart}. NEVER schedule work or study inside the sleep window.`,
    `DAILY FOCUSED STUDY TARGET: ${d.dailyStudyTargetMinutes} minutes total, ideally split into sessions of ~${d.sessionLengthMinutes} minutes with realistic 10-20 minute recovery breaks between intense blocks.`,
    d.energyNote ? `USER CONTEXT / ENERGY FOR TODAY: ${d.energyNote}` : '',
    `FIXED CONSTRAINTS FOR ${d.dayOfWeek} (MUST be preserved verbatim as fixed/commute/meal blocks without overlap):`,
    activeConstraints.length
      ? JSON.stringify(activeConstraints)
      : 'None provided yet — include sensible meal breaks (breakfast, lunch, dinner) and short restorative breaks.',
    `OPEN TASKS (prioritize by deadline urgency, priority, difficulty, preparation level, and estimated time; link linkedTaskId verbatim when scheduling a task):`,
    openTasks.length
      ? JSON.stringify(openTasks)
      : 'No open tasks recorded yet — allocate the focused study sessions to general foundation review, planning, or skill building.',
    d.recentMissedSummary ? `RECENT MISSED-BLOCK PATTERNS (design around these): ${d.recentMissedSummary}` : '',
    'OUTPUT RULES:',
    '- Return blocks sorted strictly chronologically from wake time through sleep block.',
    '- Every time uses 24-hour HH:MM format. No overlapping times.',
    '- Every block MUST include a concrete, verifiable `expectedOutput` and a sharp, 1-2 sentence `reasoning` explaining WHY that exact slot, order, and duration were chosen.',
    '- Include meal/break blocks so the day is humane and sustainable.',
    '- Aim for 10 to 18 clean blocks total.',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      input: prompt,
      system_instruction: buildMentorSystemInstruction(d.strictness),
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: {
              type: 'string',
              description: '2-3 sentence strategic briefing explaining the shape of today’s schedule and key trade-offs.',
            },
            focusMinutesPlanned: { type: 'number', description: 'Total minutes of focus/recovery/career study blocks.' },
            blocks: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  startTime: { type: 'string', description: '24h HH:MM format' },
                  endTime: { type: 'string', description: '24h HH:MM format' },
                  title: { type: 'string' },
                  type: {
                    type: 'string',
                    enum: ['fixed', 'sleep', 'meal', 'commute', 'focus', 'recovery', 'break', 'career', 'review'],
                  },
                  expectedOutput: { type: 'string', description: 'Concrete deliverable or proof of finishing this block.' },
                  priority: { type: 'string', enum: ['Critical', 'High', 'Medium', 'Low'] },
                  reasoning: { type: 'string', description: 'Concise rationale for why this specific time slot and duration were chosen.' },
                  linkedTaskId: { type: 'string', description: 'Exact task id if mapped to a user task, otherwise empty string.' },
                },
                required: ['startTime', 'endTime', 'title', 'type', 'expectedOutput', 'priority', 'reasoning'],
              },
            },
          },
          required: ['summary', 'focusMinutesPlanned', 'blocks'],
        },
      },
    });
    const text = interaction.output_text?.trim() || '{}';
    res.json(JSON.parse(text));
  } catch (err) {
    handleApiError(res, err, 'Failed to generate autonomous daily schedule.');
  }
});

// ---------------------------------------------------------------------------
// 4. Missed Block Recovery Evaluator
// ---------------------------------------------------------------------------
const recoverBlockSchema = z.object({
  strictness: z.enum(['Balanced', 'Strict', 'Intense']).default('Strict'),
  block: z.object({
    title: z.string(),
    startTime: z.string(),
    endTime: z.string(),
    expectedOutput: z.string().optional(),
    priority: z.string(),
  }),
  reason: z.string().min(3).max(1500),
  historySummary: z.string().max(2000).default(''),
  sleepStart: z.string().default('23:00'),
  suggestedRecoveryStart: z.string().regex(/^\d{2}:\d{2}$/).default('18:00'),
});

app.post('/api/schedule/recover', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = recoverBlockSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid recovery request payload.' });
    return;
  }

  const d = parsed.data;
  const prompt = [
    `The user missed this scheduled block: "${d.block.title}" (${d.block.startTime}-${d.block.endTime}, Priority: ${d.block.priority}).`,
    d.block.expectedOutput ? `Expected output was: ${d.block.expectedOutput}` : '',
    `User's stated reason: "${d.reason}"`,
    d.historySummary ? `Recent behaviour history: ${d.historySummary}` : 'No prior missed-block history recorded yet.',
    `Protected sleep starts at ${d.sleepStart}. Suggested safe recovery slot start: ${d.suggestedRecoveryStart}.`,
    'Classify the miss into exactly one of: Emergency, Poor Planning, Procrastination, Distraction.',
    'Respond in mentor voice (direct, observant, slightly sarcastic only if it is repeated procrastination/distraction — compassionate and calm if it is a genuine Emergency).',
    'Propose ONE safe, proportionate, reversible recovery sprint block (typically 25 minutes; NEVER cut into sleep or meals).',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      input: prompt,
      system_instruction: buildMentorSystemInstruction(d.strictness),
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            classification: {
              type: 'string',
              enum: ['Emergency', 'Poor Planning', 'Procrastination', 'Distraction'],
            },
            mentorResponse: { type: 'string', description: 'Direct, safe, pattern-aware mentor feedback.' },
            patternNote: { type: 'string', description: 'How this compares to recent history (or notes first recorded miss).' },
            recoveryBlock: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                startTime: { type: 'string' },
                endTime: { type: 'string' },
                expectedOutput: { type: 'string' },
                reasoning: { type: 'string' },
                priority: { type: 'string', enum: ['Critical', 'High', 'Medium', 'Low'] },
              },
              required: ['title', 'startTime', 'endTime', 'expectedOutput', 'reasoning', 'priority'],
            },
          },
          required: ['classification', 'mentorResponse', 'patternNote', 'recoveryBlock'],
        },
      },
    });
    const text = interaction.output_text?.trim() || '{}';
    res.json(JSON.parse(text));
  } catch (err) {
    handleApiError(res, err, 'Failed to evaluate missed block.');
  }
});

// ---------------------------------------------------------------------------
// 5. Natural-Language AI Task Breakdown
// ---------------------------------------------------------------------------
const taskBreakdownSchema = z.object({
  strictness: z.enum(['Balanced', 'Strict', 'Intense']).default('Strict'),
  rawInput: z.string().min(4).max(3000),
  todayDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  userContext: z.string().max(2000).default(''),
});

app.post('/api/tasks/breakdown', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = taskBreakdownSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please describe the task or deadline in a bit more detail.' });
    return;
  }

  const d = parsed.data;
  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      input: [
        `Today is ${d.todayDate}.`,
        d.userContext ? `User context: ${d.userContext}` : '',
        `Break down this deadline/task into an execution-ready structured plan:`,
        `"${d.rawInput}"`,
        'Include ordered milestones covering preparation, practice/build, revision, and mock evaluation where relevant. Define a strict, concrete proofRequirement (what screenshot, code, or artifact proves completion).',
      ]
        .filter(Boolean)
        .join('\n'),
      system_instruction: buildMentorSystemInstruction(d.strictness),
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            description: { type: 'string' },
            category: { type: 'string', enum: ['Academic', 'Assignments', 'Labs', 'Exams', 'Projects', 'Career'] },
            priority: { type: 'string', enum: ['Critical', 'High', 'Medium', 'Low'] },
            difficulty: { type: 'string', enum: ['Easy', 'Moderate', 'Hard', 'Intense'] },
            dueDate: { type: 'string', description: 'YYYY-MM-DD if inferable, otherwise empty string.' },
            estimatedMinutes: { type: 'number' },
            proofRequirement: { type: 'string' },
            followUpQuestions: { type: 'array', items: { type: 'string' } },
            milestones: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  estimatedMinutes: { type: 'number' },
                  phase: { type: 'string', enum: ['Learn', 'Practice', 'Build', 'Revision', 'Mock Eval'] },
                },
                required: ['title', 'estimatedMinutes', 'phase'],
              },
            },
          },
          required: [
            'title',
            'description',
            'category',
            'priority',
            'difficulty',
            'estimatedMinutes',
            'proofRequirement',
            'followUpQuestions',
            'milestones',
          ],
        },
      },
    });
    const text = interaction.output_text?.trim() || '{}';
    res.json(JSON.parse(text));
  } catch (err) {
    handleApiError(res, err, 'Failed to break down task.');
  }
});

// ---------------------------------------------------------------------------
// 6. Evidence-Gated Completion Background AI Evaluator (Multimodal!)
// ---------------------------------------------------------------------------
const evaluateEvidenceSchema = z.object({
  strictness: z.enum(['Balanced', 'Strict', 'Intense']).default('Strict'),
  taskTitle: z.string().min(1).max(200),
  taskDescription: z.string().max(2000).default(''),
  proofRequirement: z.string().max(600).default(''),
  category: z.string().max(60).default('Academic'),
  codeSnippet: z.string().max(8000).default(''),
  codeLanguage: z.string().max(40).default(''),
  reflectionSummary: z.string().max(4000).default(''),
  screenshotBase64: z.string().max(4_500_000).optional(),
  screenshotMimeType: z.string().max(60).optional(),
});

app.post('/api/tasks/evaluate-evidence', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = evaluateEvidenceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid evidence submission payload.' });
    return;
  }

  const d = parsed.data;
  const textPrompt = [
    `Evaluate the user's submitted proof of completion for this task:`,
    `Task: "${d.taskTitle}" (${d.category})`,
    d.taskDescription ? `Description: ${d.taskDescription}` : '',
    d.proofRequirement ? `Required proof: ${d.proofRequirement}` : 'Required proof: Clear artifact, working code, screenshot, or thorough reflection showing genuine completion.',
    d.codeSnippet ? `\nSUBMITTED CODE (${d.codeLanguage || 'text'}):\n${d.codeSnippet}` : '',
    d.reflectionSummary ? `\nSUBMITTED REFLECTION:\n${d.reflectionSummary}` : '',
    d.screenshotBase64 ? '\nA screenshot image is attached. Inspect it carefully for real progress/output.' : '',
    '\nScore fairly from 0-100 on evidence strength (not personal worth):',
    '- "Verified" (75-100): Concrete, task-relevant proof matching what was required.',
    '- "Needs Improvement" (45-74): Some effort shown, but missing verification, depth, or edge-case proof.',
    '- "Weak Evidence" (0-44): Vague claim, unrelated screenshot, placeholder code, or insufficient proof.',
  ]
    .filter(Boolean)
    .join('\n');

  const inputBlocks: Array<
    | { type: 'text'; text: string }
    | { type: 'image'; mime_type: string; data: string }
  > = [];

  if (d.screenshotBase64 && d.screenshotMimeType && /^image\/(png|jpeg|webp|gif)$/.test(d.screenshotMimeType)) {
    inputBlocks.push({
      type: 'image',
      mime_type: d.screenshotMimeType,
      data: d.screenshotBase64,
    });
  }
  inputBlocks.push({ type: 'text', text: textPrompt });

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      input: inputBlocks,
      system_instruction: buildMentorSystemInstruction(d.strictness),
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            verdict: { type: 'string', enum: ['Verified', 'Needs Improvement', 'Weak Evidence'] },
            score: { type: 'number', description: 'Evidence rigor score from 0 to 100.' },
            critique: { type: 'string', description: 'Specific, observant 2-3 sentence critique of the submitted evidence.' },
            strengths: { type: 'array', items: { type: 'string' } },
            nextAction: { type: 'string', description: 'Concrete verification step or safe follow-up action.' },
          },
          required: ['verdict', 'score', 'critique', 'strengths', 'nextAction'],
        },
      },
    });
    const text = interaction.output_text?.trim() || '{}';
    res.json(JSON.parse(text));
  } catch (err) {
    handleApiError(res, err, 'Failed to evaluate task evidence.');
  }
});

// ---------------------------------------------------------------------------
// 7. Personal AI Tutor (Mode-aware SSE streaming)
// ---------------------------------------------------------------------------
const tutorChatSchema = z.object({
  subjectName: z.string().min(1).max(120),
  mode: z.enum(['Beginner Teaching', 'Examination', 'Viva', 'Coding Practice', 'Revision', 'Mock Test']),
  weakTopics: z.string().max(1000).default(''),
  notes: z.string().max(20000).default(''),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(6000),
      })
    )
    .max(20)
    .default([]),
  message: z.string().min(1).max(4000),
});

app.post('/api/tutor/chat', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = tutorChatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid tutor request payload.' });
    return;
  }

  const d = parsed.data;
  const modeGuidelines: Record<string, string> = {
    'Beginner Teaching': 'Explain from absolute first principles with intuitive analogies, clean step-by-step progression, and one practical worked example.',
    Examination: 'Focus on structured, mark-scoring exam answers, key definitions, diagrams/steps described cleanly, and common grading traps.',
    Viva: 'Act like a firm but fair oral examiner. Probe conceptual clarity, ask follow-up "why" questions, and give sharp feedback.',
    'Coding Practice': 'Guide problem-solving step by step: approach, complexity analysis, edge cases, clean code example, and a small coding challenge.',
    Revision: 'Deliver crisp high-yield active recall summaries, contrast confusing concepts, and test retention.',
    'Mock Test': 'Present realistic timed-style questions one step at a time, grade the user’s previous answer objectively, and highlight weak areas.',
  };

  const systemInstruction = [
    `You are the LIFEOS Personal AI Tutor for the subject: "${d.subjectName}".`,
    `Active Mode: ${d.mode}. ${modeGuidelines[d.mode]}`,
    'Tone: Patient, clear, structured, encouraging yet intellectually rigorous.',
    d.weakTopics ? `Known weak topics to reinforce: ${d.weakTopics}` : '',
    d.notes ? `USER'S NOTES / SYLLABUS CONTEXT (anchor explanations here when relevant):\n${d.notes.slice(0, 12000)}` : '',
    'MANDATORY RULE: End EVERY single response with exactly ONE focused check-for-understanding question tailored to the active mode.',
  ]
    .filter(Boolean)
    .join('\n');

  const formattedInput = [
    ...d.history.map((h) => ({
      type: h.role === 'user' ? ('user_input' as const) : ('model_output' as const),
      content: [{ type: 'text' as const, text: h.content }],
    })),
    {
      type: 'user_input' as const,
      content: [{ type: 'text' as const, text: d.message }],
    },
  ];

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  try {
    const stream = await ai.interactions.create({
      model: MODEL_NAME,
      input: formattedInput,
      system_instruction: systemInstruction,
      stream: true,
      store: false,
    });
    for await (const event of stream) {
      if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        res.write(`data: ${JSON.stringify({ delta: event.delta.text })}\n\n`);
      }
    }
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (err) {
    console.error('Tutor chat error:', err instanceof Error ? err.message : String(err));
    res.write(`data: ${JSON.stringify({ error: 'Could not reach the AI tutor right now.' })}\n\n`);
    res.end();
  }
});

// ---------------------------------------------------------------------------
// 8. Career Roadmap AI Recommendations
// ---------------------------------------------------------------------------
const careerRecSchema = z.object({
  strictness: z.enum(['Balanced', 'Strict', 'Intense']).default('Strict'),
  profileSummary: z.string().max(3000),
  tracksSummary: z.string().max(4000),
  workloadSummary: z.string().max(2000),
});

app.post('/api/career/recommend', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = careerRecSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid career recommendation payload.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      input: [
        `Profile: ${parsed.data.profileSummary}`,
        `Career Tracks: ${parsed.data.tracksSummary}`,
        `Current Academic/Task Workload: ${parsed.data.workloadSummary}`,
        'Give realistic, workload-scaled career roadmap recommendations. Do NOT overload the user if they have critical deadlines.',
      ].join('\n'),
      system_instruction: buildMentorSystemInstruction(parsed.data.strictness),
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            readinessAssessment: { type: 'string' },
            weeklyBudgetMinutes: { type: 'number' },
            recommendations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  action: { type: 'string' },
                  whyNow: { type: 'string' },
                },
                required: ['title', 'action', 'whyNow'],
              },
            },
          },
          required: ['readinessAssessment', 'weeklyBudgetMinutes', 'recommendations'],
        },
      },
    });
    res.json(JSON.parse(interaction.output_text?.trim() || '{}'));
  } catch (err) {
    handleApiError(res, err, 'Failed to generate career recommendations.');
  }
});

// ---------------------------------------------------------------------------
// 9. AI Weekly Behaviour Review
// ---------------------------------------------------------------------------
const weeklyReportSchema = z.object({
  strictness: z.enum(['Balanced', 'Strict', 'Intense']).default('Strict'),
  weekRange: z.string().max(60),
  accountabilityScore: z.number().min(0).max(100),
  metricsJson: z.string().max(12000),
});

app.post('/api/analytics/weekly-report', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = weeklyReportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid weekly report payload.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      input: [
        `Generate an honest, evidence-grounded AI Weekly Behaviour Review for ${parsed.data.weekRange}.`,
        `Calculated habit accountability metric: ${parsed.data.accountabilityScore}/100 (explicitly frame as a habit metric, NEVER personal worth).`,
        `RECORDED DATABASE DATA (strictly cite only real numbers here; never fabricate stats):\n${parsed.data.metricsJson}`,
      ].join('\n'),
      system_instruction: buildMentorSystemInstruction(parsed.data.strictness),
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            headline: { type: 'string' },
            summary: { type: 'string' },
            wins: { type: 'array', items: { type: 'string' } },
            gaps: { type: 'array', items: { type: 'string' } },
            nextWeekFocus: { type: 'array', items: { type: 'string' } },
          },
          required: ['headline', 'summary', 'wins', 'gaps', 'nextWeekFocus'],
        },
      },
    });
    res.json(JSON.parse(interaction.output_text?.trim() || '{}'));
  } catch (err) {
    handleApiError(res, err, 'Failed to generate weekly behaviour review.');
  }
});

// ---------------------------------------------------------------------------
// Vite Dev Middleware / Production Static Serving
// ---------------------------------------------------------------------------
async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LIFEOS server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server boot error:', err);
  process.exit(1);
});
