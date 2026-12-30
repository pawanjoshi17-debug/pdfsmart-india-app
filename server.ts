import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import {fileURLToPath} from 'url';
import {GoogleGenAI, ThinkingLevel, Type} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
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

function getErrorStatus(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const e = err as {status?: unknown; code?: unknown};
  if (typeof e.status === 'number') return e.status;
  if (typeof e.code === 'number') return e.code;
  return undefined;
}

function stripJsonCodeFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
}

async function generateWithRetry<T>(
  primaryCall: () => Promise<T>,
  fallbackCall?: () => Promise<T>,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await primaryCall();
    } catch (err: unknown) {
      lastError = err;
      const st = getErrorStatus(err);
      const retryable = st === 429 || st === 503 || st === 500 || st === 502 || st === 504 || !st;
      if (!retryable) {
        throw err;
      }
      if (attempt < 2) {
        const delayMs = st === 429 ? 1200 * (attempt + 1) : 700 * (attempt + 1);
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }

  const lastStatus = getErrorStatus(lastError);
  if (
    fallbackCall &&
    (lastStatus === 429 || lastStatus === 503 || lastStatus === 500 || lastStatus === 502 || lastStatus === 504)
  ) {
    return await fallbackCall();
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  // Never allow browsers, proxies, or service workers to cache API responses or user document text
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });
  app.use(express.json({limit: '2mb'}));

  // Catch malformed JSON and >2MB payload errors cleanly and return JSON instead of HTML stack traces
  app.use(
    (
      err: {status?: number; type?: string; name?: string} | null,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (!err) {
        next();
        return;
      }
      if (err.type === 'entity.too.large' || err.name === 'PayloadTooLargeError' || err.status === 413) {
        res.status(413).json({
          error: 'The document text is too large for a single request (maximum 2 MB). Please try fewer pages.',
        });
        return;
      }
      if (err.type === 'entity.parse.failed' || err instanceof SyntaxError || err.status === 400) {
        res.status(400).json({
          error: 'Invalid JSON request payload.',
        });
        return;
      }
      next(err);
    },
  );

  // Lightweight in-memory sliding-window rate limiter for AI endpoints (20 req/min/IP)
  const AI_RATE_WINDOW_MS = 60_000;
  const AI_RATE_MAX_REQUESTS = 20;
  const aiRequestLog = new Map<string, number[]>();

  const aiCleanupTimer = setInterval(() => {
    const cutoff = Date.now() - AI_RATE_WINDOW_MS;
    for (const [ip, timestamps] of aiRequestLog.entries()) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        aiRequestLog.delete(ip);
      } else {
        aiRequestLog.set(ip, fresh);
      }
    }
  }, 60_000);
  aiCleanupTimer.unref();

  const aiRateLimiter: express.RequestHandler = (req, res, next) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const cutoff = now - AI_RATE_WINDOW_MS;
    const recent = (aiRequestLog.get(ip) || []).filter((ts) => ts > cutoff);

    if (recent.length >= AI_RATE_MAX_REQUESTS) {
      const oldest = recent[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldest + AI_RATE_WINDOW_MS - now) / 1000));
      const language = (req.body as {language?: unknown} | undefined)?.language === 'hi' ? 'hi' : 'en';
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error:
          language === 'hi'
            ? `बहुत अधिक AI अनुरोध भेजे गए। कृपया ${retryAfterSec} सेकंड बाद दोबारा प्रयास करें।`
            : `Too many AI requests. Please wait ${retryAfterSec} seconds and try again.`,
      });
      return;
    }

    recent.push(now);
    aiRequestLog.set(ip, recent);
    next();
  };

  app.post('/api/ai-summary', aiRateLimiter, async (req, res) => {
    const language = (req.body as {language?: unknown})?.language === 'hi' ? 'hi' : 'en';
    try {
      const body = req.body as {text?: unknown; fileName?: unknown; language?: unknown};
      const rawText = typeof body?.text === 'string' ? body.text.trim() : '';
      const fileName = typeof body?.fileName === 'string' ? body.fileName.slice(0, 160).trim() : 'Document.pdf';

      if (rawText.length < 15) {
        return res.status(400).json({
          error:
            language === 'hi'
              ? 'दस्तावेज़ में पर्याप्त पठनीय टेक्स्ट नहीं मिला। स्कैन किए गए PDF के लिए पहले OCR चलाएँ या टेक्स्ट पेस्ट करें।'
              : 'Not enough readable text was found in this document. For scanned PDFs, run local OCR first or paste document text.',
        });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error:
            language === 'hi'
              ? 'AI सारांश सेवा के लिए सर्वर में GEMINI_API_KEY कॉन्फ़िगर नहीं है। कृपया Settings > Secrets में कुंजी जाँचें।'
              : 'AI Summary requires GEMINI_API_KEY configured in Settings > Secrets.',
        });
      }

      const truncatedText = rawText.slice(0, 55000);
      const outputLangInstruction =
        language === 'hi'
          ? 'Respond completely in clear, natural Hindi (Devanagari script), keeping proper nouns, numbers, dates, and official IDs accurate.'
          : 'Respond in clear, concise, professional English.';

      const summaryContents = `Document filename: ${fileName}\n\nExtracted document content:\n"""\n${truncatedText}\n"""\n\nAnalyze this document and provide a structured executive summary, key takeaways, important factual information (names, dates, amounts, reference numbers, organizations, deadlines, terms), and concise topic keywords.`;
      const summarySystemInstruction = `You are an accurate document analyst inside PDFSmart India. ${outputLangInstruction} Never fabricate facts not present in the document. If a field has few concrete facts, include only what is genuinely present.`;
      const summarySchema = {
        type: Type.OBJECT,
        properties: {
          documentType: {
            type: Type.STRING,
            description:
              'Short label for document category such as Invoice, Contract, Report, Receipt, Resume, Certificate, Notice, or Study Notes.',
          },
          title: {
            type: Type.STRING,
            description: 'Clear human-readable title describing the document.',
          },
          summary: {
            type: Type.STRING,
            description: 'Concise 2-4 sentence executive summary of the document.',
          },
          keyPoints: {
            type: Type.ARRAY,
            items: {type: Type.STRING},
            description: '3 to 6 concise bullet takeaways from the document.',
          },
          importantInfo: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                label: {
                  type: Type.STRING,
                  description: 'Fact label e.g. Date, Total Amount, Issued By, Reference ID, Deadline.',
                },
                value: {type: Type.STRING, description: 'Exact factual value extracted from the document.'},
              },
              required: ['label', 'value'],
            },
            description: 'Up to 8 concrete factual highlights from the document.',
          },
          keywords: {
            type: Type.ARRAY,
            items: {type: Type.STRING},
            description: '5 to 10 concise keywords or tags describing the document topics.',
          },
        },
        required: ['documentType', 'title', 'summary', 'keyPoints', 'importantInfo', 'keywords'],
      };

      const response = await generateWithRetry(
        () =>
          ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: summaryContents,
            config: {
              systemInstruction: summarySystemInstruction,
              thinkingConfig: {thinkingLevel: ThinkingLevel.LOW},
              responseMimeType: 'application/json',
              responseSchema: summarySchema,
            },
          }),
        () =>
          ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents: summaryContents,
            config: {
              systemInstruction: summarySystemInstruction,
              responseMimeType: 'application/json',
              responseSchema: summarySchema,
            },
          }),
      );

      const rawJson = stripJsonCodeFences(response.text ?? '');
      if (!rawJson) {
        return res.status(502).json({
          error:
            language === 'hi'
              ? 'AI सेवा से खाली उत्तर मिला। कृपया दोबारा प्रयास करें।'
              : 'Empty response received from AI service. Please try again.',
        });
      }

      const parsed = JSON.parse(rawJson);
      return res.json({
        documentType: String(parsed.documentType || 'Document'),
        title: String(parsed.title || fileName),
        summary: String(parsed.summary || ''),
        keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints.map(String).slice(0, 8) : [],
        importantInfo: Array.isArray(parsed.importantInfo)
          ? (parsed.importantInfo as unknown[])
              .filter((x): x is {label: unknown; value: unknown} => Boolean(x && typeof x === 'object'))
              .map((x: {label: unknown; value: unknown}) => ({
                label: String(x.label || ''),
                value: String(x.value || ''),
              }))
              .filter((x: {label: string; value: string}) => Boolean(x.label && x.value))
              .slice(0, 10)
          : [],
        keywords: Array.isArray(parsed.keywords) ? parsed.keywords.map(String).slice(0, 12) : [],
      });
    } catch (err: unknown) {
      const upstreamStatus = getErrorStatus(err);
      const status =
        upstreamStatus === 429 || upstreamStatus === 503
          ? upstreamStatus
          : typeof upstreamStatus === 'number' && upstreamStatus >= 400 && upstreamStatus < 500
            ? upstreamStatus
            : 500;
      const clientMessage =
        status === 429
          ? language === 'hi'
            ? 'AI सारांश की दर सीमा पूरी हो गई है। कृपया कुछ सेकंड प्रतीक्षा करें और दोबारा प्रयास करें।'
            : 'AI summary rate limit reached. Please wait a moment and try again.'
          : status === 503
            ? language === 'hi'
              ? 'AI सेवा अभी व्यस्त है। कृपया कुछ सेकंड बाद दोबारा प्रयास करें।'
              : 'AI service is temporarily busy. Please try again in a few seconds.'
            : language === 'hi'
              ? 'AI दस्तावेज़ सारांश बनाने में समस्या आई। कृपया दोबारा प्रयास करें।'
              : 'Failed to generate AI document summary. Please try again.';
      return res.status(status).json({
        error: clientMessage,
      });
    }
  });

  app.post('/api/ai-chat', aiRateLimiter, async (req, res) => {
    try {
      const body = req.body as {
        documents?: unknown;
        question?: unknown;
        history?: unknown;
        language?: unknown;
        consentGranted?: unknown;
      };

      const language = body?.language === 'hi' ? 'hi' : 'en';

      if (body?.consentGranted !== true) {
        return res.status(400).json({
          error:
            language === 'hi'
              ? 'कृपया Gemini AI को दस्तावेज़ का टेक्स्ट भेजने की सहमति दें।'
              : 'Please confirm consent before sending extracted document text to Gemini AI.',
        });
      }

      const question = typeof body?.question === 'string' ? body.question.trim().slice(0, 2000) : '';
      if (question.length < 2) {
        return res.status(400).json({
          error: language === 'hi' ? 'कृपया एक प्रश्न लिखें।' : 'Please enter a question about your PDF.',
        });
      }

      interface IncomingPage {
        pageNumber: number;
        text: string;
      }
      interface IncomingDoc {
        name: string;
        totalPages: number;
        pages: IncomingPage[];
      }

      const rawDocs = Array.isArray(body?.documents) ? body.documents.slice(0, 3) : [];
      const documents: IncomingDoc[] = [];

      for (const item of rawDocs) {
        if (!item || typeof item !== 'object') continue;
        const d = item as {name?: unknown; totalPages?: unknown; pages?: unknown};
        const name = typeof d.name === 'string' && d.name.trim() ? d.name.trim().slice(0, 160) : 'Document.pdf';
        const rawPages = Array.isArray(d.pages) ? d.pages.slice(0, 120) : [];
        const pages: IncomingPage[] = [];

        for (const pg of rawPages) {
          if (!pg || typeof pg !== 'object') continue;
          const p = pg as {pageNumber?: unknown; text?: unknown};
          const pageNumber = Number(p.pageNumber);
          const text = typeof p.text === 'string' ? p.text.trim().slice(0, 12000) : '';
          if (Number.isInteger(pageNumber) && pageNumber >= 1 && pageNumber <= 500 && text.length > 0) {
            pages.push({pageNumber, text});
          }
        }

        if (pages.length > 0) {
          const totalPages = Math.max(
            pages.length,
            Number.isInteger(Number(d.totalPages)) ? Math.min(500, Math.max(1, Number(d.totalPages))) : pages.length,
          );
          documents.push({name, totalPages, pages});
        }
      }

      const totalReadableChars = documents.reduce(
        (sum, doc) => sum + doc.pages.reduce((pSum, p) => pSum + p.text.length, 0),
        0,
      );

      if (documents.length === 0 || totalReadableChars < 10) {
        return res.status(400).json({
          error:
            language === 'hi'
              ? 'इस PDF में पर्याप्त पठनीय टेक्स्ट नहीं मिला। स्कैन किए गए PDF के लिए पहले स्थानीय OCR चलाएँ।'
              : 'Not enough readable text was found in the uploaded PDF. For scanned PDFs, run local OCR first.',
        });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error:
            language === 'hi'
              ? 'AI चैट सेवा के लिए सर्वर में GEMINI_API_KEY कॉन्फ़िगर नहीं है। कृपया Settings > Secrets जाँचें।'
              : 'AI Chat requires GEMINI_API_KEY configured in Settings > Secrets.',
        });
      }

      // Sanitize conversation history (last 10 messages max)
      const rawHistory = Array.isArray(body?.history) ? body.history.slice(-10) : [];
      const historyLines: string[] = [];
      for (const h of rawHistory) {
        if (!h || typeof h !== 'object') continue;
        const entry = h as {role?: unknown; content?: unknown};
        const role = entry.role === 'assistant' ? 'Assistant' : entry.role === 'user' ? 'User' : null;
        const content = typeof entry.content === 'string' ? entry.content.trim().slice(0, 1800) : '';
        if (role && content) {
          historyLines.push(`${role}: ${content}`);
        }
      }

      // Smart page-based chunk selection for large PDFs
      const MAX_CONTEXT_CHARS = 72000;
      const queryTokens = `${question} ${historyLines.slice(-2).join(' ')}`
        .toLowerCase()
        .split(/[\s,.;:!?()[\]{}"'\/\\|+-]+/)
        .filter((tok) => tok.length >= 2);

      let chunked = false;
      let pagesAnalyzedCount = 0;
      const totalPagesCount = documents.reduce((s, d) => s + d.totalPages, 0);
      const contextBlocks: string[] = [];

      if (totalReadableChars <= MAX_CONTEXT_CHARS) {
        for (const doc of documents) {
          const pageText = doc.pages.map((p) => `[Page ${p.pageNumber}]\n${p.text}`).join('\n\n');
          pagesAnalyzedCount += doc.pages.length;
          contextBlocks.push(`=== DOCUMENT: "${doc.name}" (Total pages: ${doc.totalPages}) ===\n${pageText}`);
        }
      } else {
        chunked = true;
        const perDocBudget = Math.floor(MAX_CONTEXT_CHARS / documents.length);

        for (const doc of documents) {
          const scored = doc.pages.map((p) => {
            const lower = p.text.toLowerCase();
            let score = p.pageNumber <= 2 ? 4 : 0;
            for (const tok of queryTokens) {
              if (lower.includes(tok)) {
                score += tok.length >= 5 ? 3 : 2;
              }
            }
            if (/\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}|\b20\d{2}\b|\b19\d{2}\b/.test(p.text)) {
              if (/date|deadline|when|तारीख|तिथि|अंतिम/.test(question.toLowerCase())) {
                score += 4;
              }
            }
            if (/₹|rs\.?|inr|\$|total|amount|fee|राशि|कुल/.test(lower)) {
              if (/amount|price|cost|total|fee|payment|राशि|शुल्क|कीमत/.test(question.toLowerCase())) {
                score += 4;
              }
            }
            return {page: p, score};
          });

          scored.sort((a, b) => b.score - a.score || a.page.pageNumber - b.page.pageNumber);

          const chosen: IncomingPage[] = [];
          let used = 0;
          for (const item of scored) {
            if (used + item.page.text.length + 32 <= perDocBudget || chosen.length === 0) {
              chosen.push(item.page);
              used += item.page.text.length + 32;
            }
          }
          chosen.sort((a, b) => a.pageNumber - b.pageNumber);
          pagesAnalyzedCount += chosen.length;

          const pageNums = chosen.map((p) => p.pageNumber).join(', ');
          const pageText = chosen.map((p) => `[Page ${p.pageNumber}]\n${p.text}`).join('\n\n');
          contextBlocks.push(
            `=== DOCUMENT: "${doc.name}" (Total pages: ${doc.totalPages}; Relevant pages included: ${pageNums}) ===\n${pageText}`,
          );
        }
      }

      const documentContext = contextBlocks.join('\n\n');
      const multipleDocs = documents.length > 1;
      const defaultLangHint =
        language === 'hi'
          ? 'The UI language is Hindi. Respond in clear, natural Hindi (Devanagari script) unless the user explicitly asks for English. If the user asks to translate into Hindi, translate accurately into Hindi.'
          : 'The UI language is English. Respond in the same language the user asks in (English or Hindi). If the user asks to translate into Hindi, provide the full translation in clear Hindi (Devanagari script).';

      const systemInstruction = `You are PDFSmart India's accurate AI Document Assistant.
STRICT GROUNDING RULES:
1. Answer using ONLY the uploaded PDF document content provided below as your primary source of truth.
2. NEVER invent, guess, or assume names, dates, numbers, currency amounts, IDs, addresses, or clauses not present in the document.
3. Preserve all important numbers, dates, currency amounts, percentages, names, and reference IDs EXACTLY as written in the document.
4. ALWAYS include accurate page references (matching the [Page N] markers) wherever possible.${multipleDocs ? ' Multiple PDFs are uploaded—always specify the exact documentName for every fact and page reference and never mix facts across different documents.' : ''}
5. If the requested information is NOT present in the uploaded document, set "foundInDocument" to false, set "answer" to the exact sentence: "This information was not found in the uploaded document."${language === 'hi' ? ' (You may also append the Hindi line: "यह जानकारी अपलोड किए गए दस्तावेज़ में नहीं मिली।")' : ''}, keep "extractedFacts" empty, and briefly explain in "explanation" what topics ARE covered in the uploaded document instead.
6. Clearly separate verbatim/exact "extractedFacts" (direct facts from the PDF) from "explanation" (your plain-language explanation or interpretation).
7. ${defaultLangHint}`;

      const promptParts = [
        `UPLOADED DOCUMENT CONTENT:\n"""\n${documentContext}\n"""`,
        historyLines.length > 0 ? `CONVERSATION HISTORY:\n${historyLines.join('\n')}` : '',
        `CURRENT USER QUESTION:\n${question}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const chatSchema = {
        type: Type.OBJECT,
        properties: {
          foundInDocument: {
            type: Type.BOOLEAN,
            description:
              'True if the uploaded document contains relevant information to answer the user question; false if the information is missing from the document.',
          },
          answer: {
            type: Type.STRING,
            description:
              'Clear, well-structured answer grounded in the document. If foundInDocument is false, must state: "This information was not found in the uploaded document."',
          },
          extractedFacts: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                fact: {
                  type: Type.STRING,
                  description:
                    'Exact factual point extracted from the PDF, preserving exact numbers, dates, names, and amounts.',
                },
                page: {
                  type: Type.INTEGER,
                  description: '1-based page number where this fact appears.',
                },
                documentName: {
                  type: Type.STRING,
                  description: 'Filename of the uploaded PDF where this fact appears.',
                },
              },
              required: ['fact', 'page', 'documentName'],
            },
            description:
              'Up to 8 exact factual items extracted directly from the PDF (separated from AI explanation).',
          },
          explanation: {
            type: Type.STRING,
            description:
              'Plain-language AI explanation helping the user understand the extracted facts or clauses. Keep empty if not needed.',
          },
          pageReferences: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                page: {type: Type.INTEGER, description: '1-based cited page number.'},
                documentName: {type: Type.STRING, description: 'Filename of the cited PDF.'},
                snippet: {
                  type: Type.STRING,
                  description: 'Short 6-14 word description of what appears on this page.',
                },
              },
              required: ['page', 'documentName', 'snippet'],
            },
            description: 'Relevant page references backing the answer.',
          },
          followUpQuestions: {
            type: Type.ARRAY,
            items: {type: Type.STRING},
            description: '2 to 3 concise, useful follow-up questions the user can ask next about this document.',
          },
        },
        required: [
          'foundInDocument',
          'answer',
          'extractedFacts',
          'explanation',
          'pageReferences',
          'followUpQuestions',
        ],
      };

      const response = await generateWithRetry(
        () =>
          ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: promptParts,
            config: {
              systemInstruction,
              thinkingConfig: {thinkingLevel: ThinkingLevel.LOW},
              responseMimeType: 'application/json',
              responseSchema: chatSchema,
            },
          }),
        () =>
          ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents: promptParts,
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: chatSchema,
            },
          }),
      );

      const rawJson = stripJsonCodeFences(response?.text ?? '');
      if (!rawJson) {
        return res.status(502).json({
          error:
            language === 'hi'
              ? 'AI सेवा से खाली उत्तर मिला। कृपया दोबारा प्रयास करें।'
              : 'Empty response received from AI service. Please try again.',
        });
      }

      const parsed = JSON.parse(rawJson);
      const primaryDocName = documents[0].name;

      const extractedFacts = Array.isArray(parsed.extractedFacts)
        ? (parsed.extractedFacts as unknown[])
            .filter((x): x is {fact: unknown; page: unknown; documentName?: unknown} => Boolean(x && typeof x === 'object'))
            .map((x: {fact: unknown; page: unknown; documentName?: unknown}) => ({
              fact: String(x.fact || '').trim(),
              page: Math.max(1, Number.isFinite(Number(x.page)) ? Math.round(Number(x.page)) : 1),
              documentName: String(x.documentName || primaryDocName).trim(),
            }))
            .filter((x: {fact: string}) => Boolean(x.fact))
            .slice(0, 10)
        : [];

      const pageReferences = Array.isArray(parsed.pageReferences)
        ? (parsed.pageReferences as unknown[])
            .filter((x): x is {page: unknown; documentName?: unknown; snippet?: unknown} =>
              Boolean(x && typeof x === 'object'),
            )
            .map((x: {page: unknown; documentName?: unknown; snippet?: unknown}) => ({
              page: Math.max(1, Number.isFinite(Number(x.page)) ? Math.round(Number(x.page)) : 1),
              documentName: String(x.documentName || primaryDocName).trim(),
              snippet: String(x.snippet || '').trim(),
            }))
            .slice(0, 10)
        : [];

      const followUpQuestions = Array.isArray(parsed.followUpQuestions)
        ? parsed.followUpQuestions
            .map((q: unknown) => String(q || '').trim())
            .filter(Boolean)
            .slice(0, 3)
        : [];

      const foundInDocument = Boolean(parsed.foundInDocument);
      let answerText = String(parsed.answer || '').trim();
      if (!foundInDocument && !answerText.includes('This information was not found in the uploaded document.')) {
        answerText =
          language === 'hi'
            ? 'यह जानकारी अपलोड किए गए दस्तावेज़ में नहीं मिली। (This information was not found in the uploaded document.)'
            : 'This information was not found in the uploaded document.';
      }

      return res.json({
        foundInDocument,
        answer: answerText,
        extractedFacts,
        explanation: String(parsed.explanation || '').trim(),
        pageReferences,
        followUpQuestions,
        meta: {
          chunked,
          pagesAnalyzed: pagesAnalyzedCount,
          totalPages: totalPagesCount,
        },
      });
    } catch (err: unknown) {
      const upstreamStatus = getErrorStatus(err);
      const language = (req.body as {language?: unknown})?.language === 'hi' ? 'hi' : 'en';
      const status =
        upstreamStatus === 429 || upstreamStatus === 503
          ? upstreamStatus
          : typeof upstreamStatus === 'number' && upstreamStatus >= 400 && upstreamStatus < 500
            ? upstreamStatus
            : 500;
      const clientMessage =
        status === 429
          ? language === 'hi'
            ? 'AI चैट की दर सीमा पूरी हो गई है। कृपया कुछ सेकंड प्रतीक्षा करें और दोबारा प्रयास करें।'
            : 'AI chat rate limit reached. Please wait a moment and try again.'
          : status === 503
            ? language === 'hi'
              ? 'AI सेवा अभी व्यस्त है। कृपया कुछ सेकंड बाद दोबारा प्रयास करें।'
              : 'AI service is temporarily busy. Please try again in a few seconds.'
            : language === 'hi'
              ? 'अभी AI उत्तर प्राप्त करने में समस्या आई। कृपया दोबारा प्रयास करें।'
              : 'Unable to get an AI response right now. Please try again.';
      return res.status(status).json({error: clientMessage});
    }
  });

  if (!IS_PROD) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: {server: httpServer},
        ws: {server: httpServer},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        dotfiles: 'allow',
        setHeaders(res, filePath) {
          const base = path.basename(filePath);
          if (base === 'manifest.json') {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
          } else if (
            base === 'sw.js' ||
            base === 'sw-share-target.js' ||
            base.startsWith('workbox-') ||
            base === 'assetlinks.json'
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    app.use((_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`PDFSmart India server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
