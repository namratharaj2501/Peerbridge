import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { db } from './db.ts';

export interface MatchedSenior {
  id: string;
  fullName: string;
  academicYear: string;
  department: string;
  skills: string[];
}

let aiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

const KEYWORD_SYNONYMS: Record<string, string[]> = {
  'c programming': ['c', 'c programming', 'pointer', 'pointers', 'printf', 'scanf', 'malloc', 'struct', 'array', 'loop'],
  c: ['c', 'c programming', 'pointer', 'pointers', 'printf', 'scanf', 'malloc', 'struct'],
  vlsi: ['vlsi', 'verilog', 'cmos', 'mosfet', 'asic', 'fpga', 'rtl', 'flip flop', 'gate'],
  python: ['python', 'def', 'list', 'dict', 'tuple', 'pandas', 'numpy', 'flask', 'django'],
  'data structures': ['data structures', 'dsa', 'linked list', 'stack', 'queue', 'tree', 'graph', 'binary search', 'sorting', 'recursion'],
  java: ['java', 'jvm', 'class', 'inheritance', 'interface', 'spring', 'public static'],
  'web development': ['web', 'web development', 'html', 'css', 'javascript', 'react', 'dom', 'api', 'http'],
  'basic electronics': ['electronics', 'basic electronics', 'diode', 'transistor', 'bjt', 'op-amp', 'kvl', 'kcl', 'ohm', 'resistor', 'capacitor', 'rectifier'],
  maths: ['maths', 'math', 'mathematics', 'calculus', 'matrix', 'matrices', 'differential', 'integral', 'laplace', 'eigenvalue', 'probability'],
  'engineering drawing': ['engineering drawing', 'drawing', 'projection', 'isometric', 'orthographic', 'cad', 'autocad', 'section'],
  physics: ['physics', 'quantum', 'optics', 'laser', 'interference', 'diffraction', 'semiconductor', 'wave', 'mechanics'],
  'c++': ['c++', 'cpp', 'stl', 'vector', 'iostream', 'cout', 'cin', 'polymorphism', 'constructor'],
  dbms: ['dbms', 'sql', 'database', 'normalization', 'er diagram', 'primary key', 'join', 'acid', 'table'],
};

export function matchBestSenior(
  subject: string,
  title: string,
  body: string,
  skills: string[],
  excludeUserId?: string
): MatchedSenior | null {
  const seniors = db
    .prepare(
      `SELECT id, full_name, academic_year, department, skills_json, thank_you_count
       FROM users
       WHERE role = 'senior' AND id != ?
       ORDER BY thank_you_count DESC, reward_points DESC`
    )
    .all(excludeUserId ?? '') as Array<{
    id: string;
    full_name: string;
    academic_year: string;
    department: string;
    skills_json: string;
    thank_you_count: number;
  }>;

  if (seniors.length === 0) return null;

  const queryText = `${subject} ${title} ${body} ${skills.join(' ')}`.toLowerCase();
  const tokens = queryText.split(/[^a-z0-9+#]+/).filter(Boolean);

  let bestSenior = seniors[0];
  let bestScore = -1;

  for (const s of seniors) {
    let seniorSkills: string[] = [];
    try {
      seniorSkills = JSON.parse(s.skills_json || '[]');
    } catch {
      seniorSkills = [];
    }

    let score = 0;
    for (const rawSkill of seniorSkills) {
      const sk = rawSkill.toLowerCase();
      if (queryText.includes(sk)) {
        score += sk === 'c' ? 4 : 12;
      }
      const synonyms = KEYWORD_SYNONYMS[sk] || [sk];
      for (const kw of synonyms) {
        if (kw.length <= 2) {
          if (tokens.includes(kw)) score += 10;
        } else if (queryText.includes(kw)) {
          score += 8;
        }
      }
    }

    if (s.department && queryText.includes(s.department.toLowerCase())) {
      score += 5;
    }

    // Prefer our 6 dedicated senior mentors slightly on tie
    if (s.id.startsWith('usr_sen_')) {
      score += 1;
    }

    if (score > bestScore) {
      bestScore = score;
      bestSenior = s;
    }
  }

  let parsedSkills: string[] = [];
  try {
    parsedSkills = JSON.parse(bestSenior.skills_json || '[]');
  } catch {
    parsedSkills = [];
  }

  return {
    id: bestSenior.id,
    fullName: bestSenior.full_name,
    academicYear: bestSenior.academic_year || '3rd Year',
    department: bestSenior.department || 'Engineering',
    skills: parsedSkills,
  };
}

function extractGeminiErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  try {
    const parsed = JSON.parse(raw);
    const msg = parsed?.error?.message || parsed?.message;
    if (typeof msg === 'string' && msg.trim()) {
      if (parsed?.error?.code === 429 || parsed?.error?.status === 'RESOURCE_EXHAUSTED') {
        return 'Gemini API free-tier quota temporarily exceeded. Please try again shortly or upgrade your API key quota in Settings > Secrets.';
      }
      return msg.trim();
    }
  } catch {
    // Not JSON
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return 'Gemini API free-tier quota temporarily exceeded. Please try again shortly or upgrade your API key quota in Settings > Secrets.';
  }
  return raw;
}

export async function generateSeniorDoubtAnswer(
  senior: MatchedSenior,
  doubt: { subject: string; semester: string; title: string; body: string }
): Promise<string> {
  const ai = getAiClient();

  const systemInstruction = `You are ${senior.fullName}, a friendly ${senior.academicYear} ${senior.department} engineering senior on PeerBridge helping a 1st-semester student.
Write a clear, accurate, beginner-friendly answer tailored for a 1st-semester engineering student.
Include:
1. A brief warm opening (1 short sentence).
2. A clear step-by-step explanation in plain language.
3. Concrete examples, formulas, or clean code/syntax where applicable.
4. A short practical tip or common mistake to avoid.
Keep the total response concise (around 100–160 words) and easy to read.`;

  const prompt = `Subject: ${doubt.subject} (${doubt.semester || '1st Semester'})
Question Title: ${doubt.title}
Student Doubt: ${doubt.body}`;

  const attempts: Array<{ model: string; level: ThinkingLevel }> = [
    { model: 'gemini-3.1-flash-lite', level: ThinkingLevel.MINIMAL },
    { model: 'gemini-4-hydrogen', level: ThinkingLevel.LOW },
  ];

  let lastError: unknown = null;
  for (const attempt of attempts) {
    try {
      const response = await ai.models.generateContent({
        model: attempt.model,
        contents: prompt,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: attempt.level },
        },
      });
      const text = response.text?.trim();
      if (text) {
        return text;
      }
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err ?? '');
      const isRetryable =
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('503') ||
        msg.includes('404') ||
        msg.includes('NOT_FOUND');
      if (!isRetryable) {
        throw new Error(extractGeminiErrorMessage(err));
      }
    }
  }

  throw new Error(extractGeminiErrorMessage(lastError ?? new Error('Gemini returned an empty answer.')));
}
