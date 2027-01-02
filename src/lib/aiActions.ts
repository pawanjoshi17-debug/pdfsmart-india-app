import type {AiSummaryReport, Language} from '../types';

export interface EventDateCandidate {
  label: string;
  rawValue: string;
  dateIso: string; // YYYY-MM-DD
}

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

/**
 * Extracts a YYYY-MM-DD date string from common Indian & international date formats.
 */
export function parseDateToIso(raw: string): string | null {
  const s = raw.trim();

  // ISO: 2027-01-21
  const isoMatch = s.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (isValidCalendarDate(y, m, d)) return `${y}-${pad2(m)}-${pad2(d)}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY (Indian convention: day first)
  const dmyMatch = s.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})\b/);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    if (isValidCalendarDate(y, m, d)) return `${y}-${pad2(m)}-${pad2(d)}`;
  }

  // "21 Jan 2027" or "21st January, 2027"
  const namedDmy = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9}),?\s+(\d{4})\b/);
  if (namedDmy) {
    const d = Number(namedDmy[1]);
    const m = MONTH_MAP[namedDmy[2].toLowerCase()];
    const y = Number(namedDmy[3]);
    if (m && isValidCalendarDate(y, m, d)) return `${y}-${pad2(m)}-${pad2(d)}`;
  }

  // "Jan 21, 2027"
  const namedMdy = s.match(/\b([A-Za-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/);
  if (namedMdy) {
    const m = MONTH_MAP[namedMdy[1].toLowerCase()];
    const d = Number(namedMdy[2]);
    const y = Number(namedMdy[3]);
    if (m && isValidCalendarDate(y, m, d)) return `${y}-${pad2(m)}-${pad2(d)}`;
  }

  return null;
}

export function extractEventCandidates(report: AiSummaryReport): EventDateCandidate[] {
  const seen = new Set<string>();
  const candidates: EventDateCandidate[] = [];

  for (const info of report.importantInfo) {
    const iso = parseDateToIso(info.value);
    if (iso && !seen.has(iso)) {
      seen.add(iso);
      candidates.push({label: info.label, rawValue: info.value, dateIso: iso});
    }
  }

  if (candidates.length === 0) {
    const fallbackIso = parseDateToIso(`${report.title} ${report.summary}`);
    if (fallbackIso) {
      candidates.push({label: report.documentType, rawValue: fallbackIso, dateIso: fallbackIso});
    }
  }

  return candidates;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function toCompactIcsDate(dateIso: string): string {
  return dateIso.replace(/-/g, '');
}

function nextDayIso(dateIso: string): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return `${next.getUTCFullYear()}-${pad2(next.getUTCMonth() + 1)}-${pad2(next.getUTCDate())}`;
}

/**
 * Generates an RFC 5545 all-day .ics calendar event string compatible with Android/Google/Apple Calendar.
 */
export function buildIcsContent(params: {title: string; dateIso: string; description?: string}): string {
  const start = toCompactIcsDate(params.dateIso);
  const end = toCompactIcsDate(nextDayIso(params.dateIso));
  const now = new Date();
  const stamp = `${now.getUTCFullYear()}${pad2(now.getUTCMonth() + 1)}${pad2(now.getUTCDate())}T${pad2(now.getUTCHours())}${pad2(now.getUTCMinutes())}${pad2(now.getUTCSeconds())}Z`;
  const uid = `pdfsmart-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@pdfsmart.local`;
  const cleanTitle = params.title.trim().slice(0, 120) || 'PDFSmart Reminder';
  const cleanDesc = (params.description || '').trim().slice(0, 800);

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PDFSmart India//Document Reminder//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${start}`,
    `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${escapeIcsText(cleanTitle)}`,
    ...(cleanDesc ? [`DESCRIPTION:${escapeIcsText(cleanDesc)}`] : []),
    'BEGIN:VALARM',
    'TRIGGER:-PT9H',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(cleanTitle)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return `${lines.join('\r\n')}\r\n`;
}

export function downloadIcsFile(icsContent: string, baseName: string): void {
  const safeName = baseName
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 60) || 'reminder';
  const blob = new Blob([icsContent], {type: 'text/calendar;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function formatSummaryForWhatsApp(report: AiSummaryReport, fileName: string, lang: Language): string {
  const heading = lang === 'hi' ? 'मुख्य बिंदु:' : 'Key Points:';
  const factsHeading = lang === 'hi' ? 'महत्वपूर्ण तथ्य:' : 'Important Facts:';
  const footer =
    lang === 'hi'
      ? '— PDFSmart India AI से तैयार'
      : '— Summarized with PDFSmart India AI';

  const parts: string[] = [
    `*${report.title}*`,
    `(${report.documentType} · ${fileName})`,
    '',
    report.summary,
  ];

  if (report.keyPoints.length > 0) {
    parts.push('', `*${heading}*`);
    for (const pt of report.keyPoints.slice(0, 6)) {
      parts.push(`• ${pt}`);
    }
  }

  if (report.importantInfo.length > 0) {
    parts.push('', `*${factsHeading}*`);
    for (const info of report.importantInfo.slice(0, 6)) {
      parts.push(`- ${info.label}: ${info.value}`);
    }
  }

  parts.push('', footer);
  return parts.join('\n');
}

export function buildWhatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

// --- Browser Speech Synthesis (Read Aloud) ---
export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

export function stopSpeaking(): void {
  try {
    if (isSpeechSynthesisSupported()) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // Ignore
  }
}

export function speakText(text: string, lang: Language, onEnd?: () => void): boolean {
  if (!isSpeechSynthesisSupported()) return false;
  const cleaned = text.trim();
  if (!cleaned) return false;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(cleaned);
    utter.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    utter.rate = 0.98;
    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => v.lang.toLowerCase() === utter.lang.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(lang === 'hi' ? 'hi' : 'en'));
    if (preferred) utter.voice = preferred;
    if (onEnd) {
      utter.onend = () => onEnd();
      utter.onerror = () => onEnd();
    }
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    return false;
  }
}

// --- Browser Speech Recognition (Voice Input) ---
interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((ev: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void) | null;
  onerror: ((ev: {error?: string}) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export function startVoiceRecognition(
  lang: Language,
  onTranscript: (text: string) => void,
  onError: (code: string) => void,
  onEnd: () => void,
): BrowserSpeechRecognition | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) return null;
  try {
    const rec = new Ctor();
    rec.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.continuous = false;
    rec.onresult = (ev) => {
      const chunks: string[] = [];
      for (let i = 0; i < ev.results.length; i++) {
        const transcript = ev.results[i]?.[0]?.transcript;
        if (transcript) chunks.push(transcript);
      }
      const joined = chunks.join(' ').trim();
      if (joined) onTranscript(joined);
    };
    rec.onerror = (ev) => onError(ev?.error || 'unknown');
    rec.onend = () => onEnd();
    rec.start();
    return rec;
  } catch {
    onError('start_failed');
    return null;
  }
}
