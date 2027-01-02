import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Eye,
  FilePlus2,
  FileText,
  Info,
  KeyRound,
  Loader2,
  MessageSquareText,
  Mic,
  MicOff,
  RefreshCw,
  RotateCcw,
  ScanText,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  WifiOff,
  X,
} from 'lucide-react';
import {createWorker} from 'tesseract.js';
import {useApp} from '../../context/AppContext';
import {useOnlineStatus} from '../../hooks/usePWAInstall';
import {
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  speakText,
  startVoiceRecognition,
  stopSpeaking,
} from '../../lib/aiActions';
import {formatBytes, validatePdfFile} from '../../lib/fileUtils';
import {
  ExtractedPdfPage,
  extractPdfPages,
  loadPdfDocument,
  PdfLoadError,
  renderPdfPageToCanvas,
  renderPdfPageToDataUrl,
} from '../../lib/pdfjs';
import {AiChatFact, AiChatMessage, AiChatPageRef} from '../../types';
import {FileDropzone} from '../common/FileDropzone';

const MASCOT_THUMB = '/src/assets/images/purple_ai_mascot_1798563495860.jpg';
const MAX_UPLOADED_PDFS = 3;

interface LoadedChatPdf {
  id: string;
  name: string;
  size: number;
  pageCount: number;
  pages: ExtractedPdfPage[];
  wordCount: number;
  scannedPagesCount: number;
  ocrApplied: boolean;
  password?: string;
  previewPage: number;
  previewUrl: string | null;
}

interface PendingPasswordPdf {
  file: File;
  bytes: ArrayBuffer;
  replaceId?: string;
}

function createId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function countWords(pages: ExtractedPdfPage[]): number {
  const joined = pages.map((p) => p.text).join(' ').trim();
  return joined ? joined.split(/\s+/).length : 0;
}

export const AiChatScreen: React.FC = () => {
  const {t, language, setActiveTab, aiMode, setAiMode, pendingAiChatFile, clearPendingAiChatFile} = useApp();
  const isOnline = useOnlineStatus();

  const [docs, setDocs] = useState<LoadedChatPdf[]>([]);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState<boolean>(false);

  // Temporary in-memory PDF bytes (never persisted to storage, cleared on unmount / reset)
  const pdfBytesMapRef = useRef<Map<string, ArrayBuffer>>(new Map());

  // Loading & OCR states
  const [extractingText, setExtractingText] = useState<string | null>(null);
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrProgressText, setOcrProgressText] = useState<string | null>(null);
  const [ocrLang, setOcrLang] = useState<'eng' | 'hin' | 'eng+hin'>(language === 'hi' ? 'eng+hin' : 'eng');
  const ocrCancelledRef = useRef(false);

  // Password prompt state for encrypted PDFs
  const [pendingPasswordPdf, setPendingPasswordPdf] = useState<PendingPasswordPdf | null>(null);
  const [pdfPassword, setPdfPassword] = useState('');

  // Consent & Privacy state
  const [consentGranted, setConsentGranted] = useState(false);
  const [highlightConsent, setHighlightConsent] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Chat states
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Refs for file replace/add inputs & chat auto-scroll
  const addInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const replaceTargetIdRef = useRef<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const consentCardRef = useRef<HTMLDivElement>(null);
  const previewCardRef = useRef<HTMLDivElement>(null);
  const docsCountRef = useRef(0);
  const chatInputRef = useRef<HTMLTextAreaElement>(null);
  const [mascotFailed, setMascotFailed] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<{stop: () => void; abort: () => void} | null>(null);

  const activeDoc = docs.find((d) => d.id === activeDocId) ?? docs[0] ?? null;
  const totalWords = docs.reduce((sum, d) => sum + d.wordCount, 0);
  const hasScannedDoc = docs.some((d) => d.scannedPagesCount > 0 && !d.ocrApplied);
  docsCountRef.current = docs.length;

  // Always release temporary PDF buffers, speech, and mic handles when leaving the session
  useEffect(() => {
    const bytesMap = pdfBytesMapRef.current;
    return () => {
      ocrCancelledRef.current = true;
      bytesMap.clear();
      stopSpeaking();
      recognitionRef.current?.abort();
    };
  }, []);

  const handleToggleSpeakMessage = (msg: AiChatMessage) => {
    if (speakingMsgId === msg.id) {
      stopSpeaking();
      setSpeakingMsgId(null);
      return;
    }
    const textToSpeak = [msg.content, msg.explanation || ''].filter(Boolean).join('. ');
    const started = speakText(textToSpeak, language, () => setSpeakingMsgId(null));
    if (started) {
      setSpeakingMsgId(msg.id);
    } else {
      setError(
        language === 'hi'
          ? 'इस ब्राउज़र में वॉइस रीड-अलाउड समर्थित नहीं है।'
          : 'Voice read-aloud is not supported in this browser.',
      );
    }
  };

  const handleToggleVoiceInput = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    setError(null);
    const rec = startVoiceRecognition(
      language,
      (transcript) => {
        setInput((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
      },
      (code) => {
        setListening(false);
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setError(
            language === 'hi'
              ? 'माइक्रोफ़ोन की अनुमति दें ताकि बोलकर सवाल पूछ सकें।'
              : 'Please allow microphone permission to ask questions by voice.',
          );
        } else if (code !== 'no-speech' && code !== 'aborted') {
          setError(
            language === 'hi'
              ? 'आवाज़ पहचानने में समस्या आई। कृपया फिर प्रयास करें।'
              : 'Could not recognize speech. Please try again.',
          );
        }
      },
      () => {
        setListening(false);
        recognitionRef.current = null;
      },
    );
    if (rec) {
      recognitionRef.current = rec;
      setListening(true);
    }
  };

  // Scroll to bottom when new messages or typing indicator appear
  useEffect(() => {
    if (messages.length > 0 || sending) {
      chatEndRef.current?.scrollIntoView({behavior: 'smooth', block: 'nearest'});
    }
  }, [messages.length, sending]);

  // Keep welcome message localized if user toggles EN <-> HI before chatting
  useEffect(() => {
    setMessages((prev) =>
      prev.map((m) => (m.isWelcome ? {...m, content: t.aiChat.welcomeMessage} : m)),
    );
  }, [t.aiChat.welcomeMessage]);

  const ensureWelcomeMessage = useCallback(() => {
    setMessages((prev) => {
      if (prev.length > 0) return prev;
      return [
        {
          id: createId(),
          role: 'assistant',
          content: t.aiChat.welcomeMessage,
          createdAt: Date.now(),
          isWelcome: true,
        },
      ];
    });
  }, [t.aiChat.welcomeMessage]);

  const parseAndAddPdf = useCallback(
    async (file: File, existingBytes?: ArrayBuffer, password?: string, replaceId?: string) => {
      setError(null);
      setStatusNotice(null);

      if (!replaceId && docsCountRef.current >= MAX_UPLOADED_PDFS) {
        setError(t.aiChat.maxDocsHint);
        return;
      }

      if (!existingBytes) {
        const check = await validatePdfFile(file);
        if (!check.valid) {
          setError(t[check.errorKey as keyof typeof t] as string);
          return;
        }
      }

      setExtractingText(`${t.aiChat.extractingStatus} (${file.name})`);

      try {
        const bytes = existingBytes ?? (await file.arrayBuffer());
        const pdfDoc = await loadPdfDocument(bytes, password);
        const pageCount = pdfDoc.numPages;

        const pages = await extractPdfPages(pdfDoc, 100, (cur, tot) => {
          setExtractingText(`${t.aiChat.extractingStatus} (${cur}/${tot})`);
        });

        const thumb = await renderPdfPageToDataUrl(pdfDoc, 1, 0.95);
        await pdfDoc.destroy();

        const docId = replaceId || createId();
        pdfBytesMapRef.current.set(docId, bytes);

        const scannedPagesCount = pages.filter((p) => p.charCount < 25).length;
        const newDoc: LoadedChatPdf = {
          id: docId,
          name: file.name,
          size: file.size,
          pageCount,
          pages,
          wordCount: countWords(pages),
          scannedPagesCount,
          ocrApplied: false,
          password,
          previewPage: 1,
          previewUrl: thumb,
        };

        setPendingPasswordPdf(null);
        setPdfPassword('');

        if (pageCount > 100) {
          setStatusNotice(
            language === 'hi'
              ? `"${file.name}" में ${pageCount} पेज हैं। पहले 100 पेजों का टेक्स्ट पढ़ा गया है।`
              : `"${file.name}" has ${pageCount} pages. Text from the first 100 pages was indexed for AI Chat.`,
          );
        }

        setDocs((prev) => {
          if (replaceId) {
            return prev.map((d) => (d.id === replaceId ? newDoc : d));
          }
          docsCountRef.current = prev.length + 1;
          return [...prev, newDoc];
        });
        setActiveDocId(docId);

        if (replaceId) {
          // Reset chat when replacing a document so old context isn't mixed with new file
          setMessages([
            {
              id: createId(),
              role: 'assistant',
              content: t.aiChat.welcomeMessage,
              createdAt: Date.now(),
              isWelcome: true,
            },
          ]);
        } else {
          ensureWelcomeMessage();
        }
      } catch (err) {
        if (err instanceof PdfLoadError && err.kind === 'password_required') {
          const bytes = existingBytes ?? (await file.arrayBuffer());
          setPendingPasswordPdf({file, bytes, replaceId});
          setError(null);
        } else if (err instanceof PdfLoadError && err.kind === 'incorrect_password') {
          setError(t.errWrongPassword);
        } else {
          setError(t.errCorruptedPdf);
        }
      } finally {
        setExtractingText(null);
      }
    },
    [ensureWelcomeMessage, language, t],
  );

  // Handle PDF handed off from Recent Files / Files screen
  useEffect(() => {
    if (pendingAiChatFile) {
      const f = pendingAiChatFile;
      clearPendingAiChatFile();
      void parseAndAddPdf(f);
    }
  }, [pendingAiChatFile, clearPendingAiChatFile, parseAndAddPdf]);

  const handleFilesSelected = async (selectedFiles: File[]) => {
    const remainingSlots = MAX_UPLOADED_PDFS - docs.length;
    const toLoad = selectedFiles.slice(0, Math.max(1, remainingSlots));
    for (const f of toLoad) {
      await parseAndAddPdf(f);
    }
  };

  const handleSubmitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingPasswordPdf || !pdfPassword.trim()) return;
    await parseAndAddPdf(
      pendingPasswordPdf.file,
      pendingPasswordPdf.bytes,
      pdfPassword,
      pendingPasswordPdf.replaceId,
    );
  };

  const handleChangePreviewPage = async (docId: string, targetPage: number) => {
    const targetDoc = docs.find((d) => d.id === docId);
    const bytes = pdfBytesMapRef.current.get(docId);
    if (!targetDoc || !bytes) return;

    const clamped = Math.max(1, Math.min(targetDoc.pageCount, targetPage));
    setActiveDocId(docId);

    try {
      const pdfDoc = await loadPdfDocument(bytes, targetDoc.password);
      const url = await renderPdfPageToDataUrl(pdfDoc, clamped, 0.95);
      await pdfDoc.destroy();
      setDocs((prev) =>
        prev.map((d) => (d.id === docId ? {...d, previewPage: clamped, previewUrl: url} : d)),
      );
    } catch {
      setError(t.errReadFailed);
    }
  };

  const handleJumpToCitation = async (documentName: string, pageNumber: number) => {
    const target =
      docs.find((d) => d.name.toLowerCase() === documentName.toLowerCase()) ??
      docs.find((d) => d.name.toLowerCase().includes(documentName.toLowerCase())) ??
      docs[0];
    if (!target) return;
    setShowPreview(true);
    await handleChangePreviewPage(target.id, pageNumber);
    previewCardRef.current?.scrollIntoView({behavior: 'smooth', block: 'nearest'});
  };

  const handleRemoveDoc = (docId: string) => {
    pdfBytesMapRef.current.delete(docId);
    setDocs((prev) => {
      const next = prev.filter((d) => d.id !== docId);
      if (activeDocId === docId) {
        setActiveDocId(next[0]?.id ?? null);
      }
      if (next.length === 0) {
        setMessages([]);
        setConsentGranted(false);
        setStatusNotice(t.aiChat.sessionClearedNotice);
      }
      return next;
    });
  };

  const handleRunLocalOcr = async () => {
    if (docs.length === 0 || ocrRunning) return;
    ocrCancelledRef.current = false;
    setOcrRunning(true);
    setError(null);
    setStatusNotice(null);

    try {
      const worker = await createWorker(ocrLang);
      const updatedDocs: LoadedChatPdf[] = [];

      for (const docItem of docs) {
        const bytes = pdfBytesMapRef.current.get(docItem.id);
        if (!bytes || docItem.scannedPagesCount === 0) {
          updatedDocs.push(docItem);
          continue;
        }

        const pdfDoc = await loadPdfDocument(bytes, docItem.password);
        const pagesCopy = docItem.pages.map((p) => ({...p}));
        const sparsePages = pagesCopy.filter((p) => p.charCount < 25).slice(0, 8);

        for (let i = 0; i < sparsePages.length; i++) {
          if (ocrCancelledRef.current) break;
          const target = sparsePages[i];
          setOcrProgressText(
            `${t.aiChat.ocrRunningStatus} (${docItem.name} · ${t.page} ${target.pageNumber} · ${i + 1}/${sparsePages.length})`,
          );
          const {canvas} = await renderPdfPageToCanvas(pdfDoc, target.pageNumber, 1.8);
          const {data} = await worker.recognize(canvas);
          const recognized = (data.text || '').trim();
          if (recognized) {
            const idx = pagesCopy.findIndex((p) => p.pageNumber === target.pageNumber);
            if (idx >= 0) {
              pagesCopy[idx] = {
                pageNumber: target.pageNumber,
                text: recognized,
                charCount: recognized.length,
              };
            }
          }
        }

        await pdfDoc.destroy();
        const remainingSparse = pagesCopy.filter((p) => p.charCount < 25).length;
        updatedDocs.push({
          ...docItem,
          pages: pagesCopy,
          wordCount: countWords(pagesCopy),
          scannedPagesCount: remainingSparse,
          ocrApplied: true,
        });
      }

      await worker.terminate();

      if (ocrCancelledRef.current) {
        setError(t.errCancelled);
      } else {
        setDocs(updatedDocs);
        const extractedWords = updatedDocs.reduce((s, d) => s + d.wordCount, 0);
        if (extractedWords < 5) {
          setError(t.ocr.emptyResult);
        } else {
          setStatusNotice(t.aiChat.ocrDoneNote);
        }
      }
    } catch {
      setError(t.errGeneric);
    } finally {
      setOcrRunning(false);
      setOcrProgressText(null);
    }
  };

  const handleSendMessage = async (overrideQuestion?: string) => {
    const questionText = (overrideQuestion ?? input).trim();
    if (!questionText || sending || docs.length === 0) return;

    if (!isOnline) {
      setError(
        language === 'hi'
          ? 'AI चैट के लिए सक्रिय इंटरनेट कनेक्शन आवश्यक है। कृपया ऑनलाइन होने पर दोबारा प्रयास करें।'
          : 'AI Chat with PDF requires an active internet connection and does not work offline.',
      );
      return;
    }

    if (!consentGranted) {
      setHighlightConsent(true);
      setError(t.aiChat.consentRequiredAlert);
      consentCardRef.current?.scrollIntoView({behavior: 'smooth', block: 'center'});
      return;
    }

    const docsPayload = docs
      .map((d) => ({
        name: d.name,
        totalPages: d.pageCount,
        pages: d.pages
          .filter((p) => p.text.trim().length > 0)
          .slice(0, 100)
          .map((p) => ({pageNumber: p.pageNumber, text: p.text.slice(0, 12000)})),
      }))
      .filter((d) => d.pages.length > 0);

    if (docsPayload.length === 0) {
      setError(t.aiChat.scannedDetectedBody);
      return;
    }

    setError(null);
    setStatusNotice(null);
    setHighlightConsent(false);
    if (!overrideQuestion) setInput('');

    const userMsg: AiChatMessage = {
      id: createId(),
      role: 'user',
      content: questionText,
      createdAt: Date.now(),
    };

    const historyForApi = messages
      .filter((m) => !m.isWelcome && !m.isError)
      .slice(-10)
      .map((m) => ({
        role: m.role,
        content: m.content,
      }));

    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      const res = await fetch('/api/ai-chat', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          documents: docsPayload,
          question: questionText,
          history: historyForApi,
          language,
          consentGranted: true,
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        const errMsg = data?.error || t.errGeneric;
        setMessages((prev) => [
          ...prev,
          {
            id: createId(),
            role: 'assistant',
            content: errMsg,
            createdAt: Date.now(),
            isError: true,
          },
        ]);
        return;
      }

      const aiMsg: AiChatMessage = {
        id: createId(),
        role: 'assistant',
        content: String(data.answer || t.aiChat.notFoundFallback),
        createdAt: Date.now(),
        foundInDocument: Boolean(data.foundInDocument),
        extractedFacts: Array.isArray(data.extractedFacts) ? (data.extractedFacts as AiChatFact[]) : [],
        explanation: typeof data.explanation === 'string' ? data.explanation : '',
        pageReferences: Array.isArray(data.pageReferences) ? (data.pageReferences as AiChatPageRef[]) : [],
        followUpQuestions: Array.isArray(data.followUpQuestions) ? (data.followUpQuestions as string[]) : [],
        chunkedNote:
          data.meta?.chunked && data.meta?.pagesAnalyzed
            ? {pagesAnalyzed: Number(data.meta.pagesAnalyzed), totalPages: Number(data.meta.totalPages)}
            : undefined,
      };

      setMessages((prev) => [...prev, aiMsg]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: createId(),
          role: 'assistant',
          content: t.errGeneric,
          createdAt: Date.now(),
          isError: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleCopyMessage = async (msg: AiChatMessage) => {
    const sections: string[] = [msg.content];
    if (msg.extractedFacts && msg.extractedFacts.length > 0) {
      sections.push(
        `\n${t.aiChat.extractedFactsHeading}:\n` +
          msg.extractedFacts.map((f) => `• ${f.fact} (${t.page} ${f.page})`).join('\n'),
      );
    }
    if (msg.explanation) {
      sections.push(`\n${t.aiChat.aiExplanationHeading}:\n${msg.explanation}`);
    }
    if (msg.pageReferences && msg.pageReferences.length > 0) {
      sections.push(
        `\n${t.aiChat.pageRefsHeading}: ` +
          msg.pageReferences
            .map((r) => (docs.length > 1 ? `${r.documentName} (${t.page} ${r.page})` : `${t.page} ${r.page}`))
            .join(', '),
      );
    }
    try {
      await navigator.clipboard.writeText(sections.join('\n'));
      setCopiedId(msg.id);
      window.setTimeout(() => setCopiedId((curr) => (curr === msg.id ? null : curr)), 2000);
    } catch {
      // Ignore clipboard failures on restricted contexts
    }
  };

  const handleClearConversation = () => {
    setError(null);
    setMessages([
      {
        id: createId(),
        role: 'assistant',
        content: t.aiChat.welcomeMessage,
        createdAt: Date.now(),
        isWelcome: true,
      },
    ]);
  };

  const handleNewPdfChat = () => {
    ocrCancelledRef.current = true;
    pdfBytesMapRef.current.clear();
    setDocs([]);
    setActiveDocId(null);
    setPendingPasswordPdf(null);
    setPdfPassword('');
    setMessages([]);
    setInput('');
    setConsentGranted(false);
    setHighlightConsent(false);
    setError(null);
    setShowPreview(false);
    setStatusNotice(t.aiChat.sessionClearedNotice);
  };

  const hasUserMessages = messages.some((m) => m.role === 'user');

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-28 md:pb-14 space-y-5 overflow-x-clip">
      {/* Hidden inputs for Add PDF and Replace PDF */}
      <input
        ref={addInputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length > 0) void handleFilesSelected(files);
          e.target.value = '';
        }}
      />
      <input
        ref={replaceInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          const targetId = replaceTargetIdRef.current;
          if (f && targetId) {
            void parseAndAddPdf(f, undefined, undefined, targetId);
          }
          replaceTargetIdRef.current = null;
          e.target.value = '';
        }}
      />

      {/* Compact AI Assistant Top Bar */}
      <div className="space-y-3.5">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              aria-label={t.back}
              className="min-h-[42px] min-w-[42px] rounded-full bg-white dark:bg-[#1B1636] border border-[#EDE8FF] dark:border-[#2C2552] shadow-lavender flex items-center justify-center text-[#17132B] dark:text-white hover:bg-[#EFEAFF] dark:hover:bg-[#27204B] transition shrink-0"
            >
              <ArrowLeft className="w-4.5 h-4.5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-[#17132B] dark:text-white truncate leading-tight">
                {language === 'hi' ? 'AI सहायक' : 'AI Assistant'}
              </h1>
              {activeDoc ? (
                <div className="mt-1 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EFEAFF] dark:bg-[#28204F] text-[11px] font-semibold text-[#5B3DF5] dark:text-[#DDD6FE] max-w-full">
                  <FileText className="w-3 h-3 shrink-0" />
                  <span className="truncate max-w-[160px] sm:max-w-[260px]">{activeDoc.name}</span>
                  <span className="tabular-nums opacity-75 shrink-0">· {formatBytes(activeDoc.size)}</span>
                </div>
              ) : (
                <p className="text-xs text-[#6B638C] dark:text-[#A69DC9] truncate">{t.aiChat.subtitle}</p>
              )}
            </div>
          </div>

          {docs.length > 0 && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleClearConversation}
                aria-label={t.aiChat.clearChat}
                className="min-h-[38px] px-3 rounded-full bg-white dark:bg-[#1B1636] border border-[#EDE8FF] dark:border-[#2C2552] shadow-lavender text-[#4C4370] dark:text-[#DDD6FE] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap hover:bg-[#EFEAFF] dark:hover:bg-[#27204B] transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t.aiChat.clearChat}</span>
              </button>
              <button
                type="button"
                onClick={handleNewPdfChat}
                aria-label={t.aiChat.newPdfChat}
                className="min-h-[38px] px-3 rounded-full bg-[#5B3DF5] hover:bg-[#4F32E0] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shadow-sm shadow-[#5B3DF5]/25 transition"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t.aiChat.newPdfChat}</span>
              </button>
            </div>
          )}
        </div>

        {/* Mode Switcher: AI Summary | AI Chat */}
        <div
          role="tablist"
          aria-label="AI Mode"
          className="inline-flex items-center p-1 rounded-full bg-[#EFEAFF] dark:bg-[#1B1636] border border-[#E4DCFF] dark:border-[#2C2552] w-full sm:w-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={aiMode === 'summary'}
            onClick={() => setAiMode('summary')}
            className={`flex-1 sm:flex-none min-h-[40px] px-5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
              aiMode === 'summary'
                ? 'bg-[#5B3DF5] text-white shadow-sm shadow-[#5B3DF5]/30'
                : 'text-[#544B7A] dark:text-[#C4B5FD] hover:text-[#17132B] dark:hover:text-white'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>{language === 'hi' ? 'AI समरी' : 'AI Summary'}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={aiMode === 'chat'}
            onClick={() => setAiMode('chat')}
            className={`flex-1 sm:flex-none min-h-[40px] px-5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
              aiMode === 'chat'
                ? 'bg-[#5B3DF5] text-white shadow-sm shadow-[#5B3DF5]/30'
                : 'text-[#544B7A] dark:text-[#C4B5FD] hover:text-[#17132B] dark:hover:text-white'
            }`}
          >
            <MessageSquareText className="w-4 h-4" />
            <span>{language === 'hi' ? 'AI चैट' : 'AI Chat'}</span>
          </button>
        </div>
      </div>

      {/* Global Alerts */}
      {!isOnline && (
        <div
          role="status"
          className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/35 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-amber-950 dark:text-amber-200"
        >
          <WifiOff className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <span>
            {language === 'hi'
              ? 'आप अभी ऑफ़लाइन हैं। AI चैट ऑफ़लाइन उपलब्ध नहीं है — Gemini AI उत्तरों के लिए इंटरनेट से जुड़ें। स्थानीय PDF टूल ऑफ़लाइन चलते हैं।'
              : 'You are currently offline. AI Chat with PDF requires an active internet connection and cannot answer offline. Local PDF tools remain available.'}
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 flex items-start justify-between gap-3 text-xs sm:text-sm text-rose-950 dark:text-rose-200"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label={t.close}
            className="p-1 rounded-full hover:bg-rose-100 dark:hover:bg-rose-900/40 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {statusNotice && (
        <div
          role="status"
          className="rounded-2xl border border-[#A7F3D0] dark:border-emerald-900/60 bg-[#ECFDF5] dark:bg-[#0B2E24] px-4 py-3 flex items-center justify-between gap-2.5 text-sm font-semibold text-[#059669] dark:text-[#34D399]"
        >
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{statusNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            aria-label={t.close}
            className="p-1 rounded-full hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Local Extraction Progress Banner */}
      {extractingText && (
        <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-4 flex items-center gap-3 shadow-lavender">
          <Loader2 className="w-5 h-5 text-[#5B3DF5] dark:text-[#A78BFA] animate-spin shrink-0" />
          <span className="text-sm font-semibold text-[#17132B] dark:text-white">{extractingText}</span>
        </div>
      )}

      {/* Password-Protected PDF Inline Prompt */}
      {pendingPasswordPdf && (
        <form
          onSubmit={(e) => {
            void handleSubmitPassword(e);
          }}
          className="rounded-2xl border border-[#DDD3FF] dark:border-[#3E3373] bg-white dark:bg-[#1B1636] p-5 shadow-lavender space-y-3.5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#EFEAFF] dark:bg-[#28204F] text-[#5B3DF5] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#17132B] dark:text-white">
                  {t.aiChat.passwordTitle}
                </h2>
                <p className="text-sm text-[#6B638C] dark:text-[#A69DC9] mt-0.5">
                  {pendingPasswordPdf.file.name} — {t.aiChat.passwordDesc}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setPendingPasswordPdf(null);
                setPdfPassword('');
              }}
              aria-label={t.cancel}
              className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-[#6B638C] hover:bg-[#EFEAFF] dark:hover:bg-[#241E46]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="password"
              value={pdfPassword}
              onChange={(e) => setPdfPassword(e.target.value)}
              placeholder={t.aiChat.passwordPlaceholder}
              className="flex-1 min-h-[46px] px-4 rounded-2xl border border-[#E6E0FA] dark:border-[#352C63] bg-[#F8F6FF] dark:bg-[#120E24] text-sm text-[#17132B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#5B3DF5]/30"
              autoFocus
            />
            <button
              type="submit"
              disabled={!pdfPassword.trim()}
              className="min-h-[46px] px-5 rounded-full bg-[#5B3DF5] hover:bg-[#4F32E0] text-white text-sm font-bold disabled:opacity-40 whitespace-nowrap shadow-sm shadow-[#5B3DF5]/25"
            >
              {t.aiChat.unlockAndRead}
            </button>
          </div>
        </form>
      )}

      {/* Initial Empty State: Upload PDF */}
      {docs.length === 0 ? (
        <div className="space-y-4">
          <FileDropzone
            accept="application/pdf,.pdf"
            multiple
            label={t.aiChat.selectPdf}
            onFilesSelected={(files) => {
              void handleFilesSelected(files);
            }}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-5 flex items-start gap-3.5 shadow-lavender">
              <div className="w-10 h-10 rounded-2xl bg-[#ECFDF5] dark:bg-[#0B2E24] text-[#10B981] dark:text-[#34D399] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-[#17132B] dark:text-white">{t.aiChat.consentTitle}</h2>
                <p className="text-xs sm:text-sm text-[#6B638C] dark:text-[#A69DC9] leading-relaxed">
                  {t.aiChat.consentBody}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-5 flex items-start gap-3.5 shadow-lavender">
              <div className="w-10 h-10 rounded-2xl bg-[#EFEAFF] dark:bg-[#28204F] text-[#5B3DF5] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
                <BookOpen className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-[#17132B] dark:text-white">
                  {t.aiChat.extractedFactsHeading}
                </h2>
                <p className="text-xs sm:text-sm text-[#6B638C] dark:text-[#A69DC9] leading-relaxed">
                  {t.aiChat.maxDocsHint}
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Main Active Chat Workspace */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Uploaded PDF(s), Preview & OCR Controls */}
          <section
            ref={previewCardRef}
            className="lg:col-span-5 space-y-4 lg:sticky lg:top-20"
          >
            {/* Uploaded Documents Card */}
            <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-4 sm:p-5 shadow-lavender space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#17132B] dark:text-white">
                  {t.aiSummary.docPreview} ({docs.length}/{MAX_UPLOADED_PDFS})
                </h2>

                <div className="flex items-center gap-1.5">
                  {docs.length < MAX_UPLOADED_PDFS && (
                    <button
                      type="button"
                      onClick={() => addInputRef.current?.click()}
                      className="min-h-[36px] px-3 rounded-full border border-[#E6E0FA] dark:border-[#352C63] text-xs font-bold text-[#5B3DF5] dark:text-[#DDD6FE] hover:bg-[#EFEAFF] dark:hover:bg-[#27204B] inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <FilePlus2 className="w-3.5 h-3.5" />
                      <span>{t.aiChat.addAnotherPdf}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowPreview((v) => !v)}
                    className="lg:hidden min-h-[36px] px-3 rounded-full bg-[#5B3DF5] text-white text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{showPreview ? t.aiChat.hidePreview : t.aiChat.showPreview}</span>
                    {showPreview ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Document List */}
              <div className="space-y-2">
                {docs.map((docItem) => {
                  const isActive = activeDoc?.id === docItem.id;
                  return (
                    <div
                      key={docItem.id}
                      className={`rounded-2xl border p-3 transition ${
                        isActive
                          ? 'border-[#5B3DF5] bg-[#F8F6FF] dark:bg-[#241E46]'
                          : 'border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636]'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => setActiveDocId(docItem.id)}
                          className="flex items-start gap-2.5 flex-1 min-w-0 text-left"
                        >
                          <div className="w-9 h-9 rounded-xl bg-[#EFEAFF] dark:bg-[#28204F] text-[#5B3DF5] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
                            <FileText className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold text-[#17132B] dark:text-white truncate">
                              {docItem.name}
                            </p>
                            <p className="text-xs text-[#6B638C] dark:text-[#A69DC9] tabular-nums mt-0.5">
                              {formatBytes(docItem.size)} · {docItem.pageCount} {t.pages} · {docItem.wordCount}{' '}
                              {t.aiSummary.wordsExtracted}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              replaceTargetIdRef.current = docItem.id;
                              replaceInputRef.current?.click();
                            }}
                            title={t.aiChat.replacePdf}
                            aria-label={t.aiChat.replacePdf}
                            className="min-h-[36px] min-w-[36px] rounded-xl text-[#6B638C] hover:text-[#17132B] dark:hover:text-white hover:bg-[#EFEAFF] dark:hover:bg-[#28204F] flex items-center justify-center"
                          >
                            <RefreshCw className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveDoc(docItem.id)}
                            title={t.aiChat.removePdf}
                            aria-label={t.aiChat.removePdf}
                            className="min-h-[36px] min-w-[36px] rounded-full text-[#8A82A8] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* PDF Visual Preview (always visible on desktop, toggleable on mobile) */}
              {activeDoc?.previewUrl && (
                <div className={`${showPreview ? 'block' : 'hidden lg:block'} space-y-3 pt-1`}>
                  <div className="rounded-2xl bg-[#F8F6FF] dark:bg-[#120E24] border border-[#EAE4FF] dark:border-[#2B244E] p-3 flex items-center justify-center">
                    <img
                      src={activeDoc.previewUrl}
                      alt={`${activeDoc.name} page ${activeDoc.previewPage}`}
                      className="max-h-[320px] w-auto object-contain rounded-xl shadow-xs"
                    />
                  </div>

                  {activeDoc.pageCount > 1 && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#6B638C] dark:text-[#A69DC9] truncate">
                        {activeDoc.name}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={activeDoc.previewPage <= 1}
                          onClick={() => {
                            void handleChangePreviewPage(activeDoc.id, activeDoc.previewPage - 1);
                          }}
                          aria-label={language === 'hi' ? 'पिछला पेज' : 'Previous page'}
                          className="min-h-[38px] min-w-[38px] rounded-xl border border-[#E6E0FA] dark:border-[#352C63] flex items-center justify-center disabled:opacity-30"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="text-xs font-bold px-2 tabular-nums">
                          {activeDoc.previewPage}/{activeDoc.pageCount}
                        </span>
                        <button
                          type="button"
                          disabled={activeDoc.previewPage >= activeDoc.pageCount}
                          onClick={() => {
                            void handleChangePreviewPage(activeDoc.id, activeDoc.previewPage + 1);
                          }}
                          aria-label={language === 'hi' ? 'अगला पेज' : 'Next page'}
                          className="min-h-[38px] min-w-[38px] rounded-xl border border-[#E6E0FA] dark:border-[#352C63] flex items-center justify-center disabled:opacity-30"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Scanned PDF OCR Assistant */}
              {hasScannedDoc && (
                <div className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/90 dark:bg-amber-950/30 p-4 space-y-3">
                  <div className="space-y-1">
                    <p className="text-xs font-extrabold text-amber-950 dark:text-amber-200">
                      {t.aiChat.scannedDetectedTitle}
                    </p>
                    <p className="text-xs text-amber-900/90 dark:text-amber-300 leading-relaxed">
                      {t.aiChat.scannedDetectedBody}
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        {id: 'eng', label: t.ocr.langEng},
                        {id: 'hin', label: t.ocr.langHin},
                        {id: 'eng+hin', label: t.ocr.langBoth},
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={ocrRunning}
                        onClick={() => setOcrLang(opt.id)}
                        className={`min-h-[38px] px-2 rounded-full text-[11px] font-bold border transition whitespace-nowrap ${
                          ocrLang === opt.id
                            ? 'bg-[#5B3DF5] text-white border-[#5B3DF5]'
                            : 'bg-white dark:bg-[#1B1636] text-[#4C4370] dark:text-[#DDD6FE] border-amber-200 dark:border-[#352C63]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {ocrProgressText && (
                    <p className="text-xs font-semibold text-amber-950 dark:text-amber-200">{ocrProgressText}</p>
                  )}

                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={ocrRunning}
                      onClick={() => {
                        void handleRunLocalOcr();
                      }}
                      className="flex-1 min-h-[44px] px-4 rounded-full bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {ocrRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanText className="w-4 h-4" />}
                      <span>{ocrRunning ? t.processing : t.aiChat.runOcrBtn}</span>
                    </button>
                    {ocrRunning && (
                      <button
                        type="button"
                        onClick={() => {
                          ocrCancelledRef.current = true;
                        }}
                        className="min-h-[44px] px-3.5 rounded-full border border-amber-300 dark:border-amber-800 text-xs font-bold text-amber-900 dark:text-amber-200"
                      >
                        {t.cancel}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Session Privacy Bar */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F3F0FF] dark:border-[#29224E] text-xs text-[#6B638C] dark:text-[#A69DC9]">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" />
                  <span className="truncate">{t.aiChat.privacySessionNote}</span>
                </span>
                <button
                  type="button"
                  onClick={handleNewPdfChat}
                  className="text-xs font-bold text-[#5B3DF5] dark:text-[#A78BFA] hover:underline whitespace-nowrap shrink-0"
                >
                  {t.aiChat.endSessionClear}
                </button>
              </div>
            </div>
          </section>

          {/* Right Column: Consent Card + Conversational Chat UI */}
          <section className="lg:col-span-7 flex flex-col space-y-4 min-w-0">
            {/* Explicit Gemini AI Privacy Consent Gate */}
            <div
              ref={consentCardRef}
              className={`rounded-2xl border p-4 sm:p-5 transition shadow-lavender ${
                consentGranted
                  ? 'border-[#A7F3D0] dark:border-emerald-900/60 bg-[#ECFDF5] dark:bg-[#0B2E24]/70'
                  : highlightConsent
                    ? 'border-[#5B3DF5] bg-[#EFEAFF] dark:bg-[#28204F] ring-2 ring-[#5B3DF5]/30'
                    : 'border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636]'
              }`}
            >
              <div className="flex items-start gap-3">
                <ShieldCheck
                  className={`w-5 h-5 shrink-0 mt-0.5 ${
                    consentGranted ? 'text-[#10B981]' : 'text-[#5B3DF5] dark:text-[#A78BFA]'
                  }`}
                />
                <div className="space-y-2.5 min-w-0 flex-1">
                  <div>
                    <h3 className="text-sm font-bold text-[#17132B] dark:text-white">{t.aiChat.consentTitle}</h3>
                    <p className="mt-0.5 text-xs text-[#544B7A] dark:text-[#C4B5FD] leading-relaxed">
                      {t.aiChat.consentBody}
                    </p>
                  </div>
                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={consentGranted}
                      onChange={(e) => {
                        setConsentGranted(e.target.checked);
                        if (e.target.checked) {
                          setHighlightConsent(false);
                          setError(null);
                        }
                      }}
                      className="mt-0.5 w-4 h-4 rounded accent-[#5B3DF5] shrink-0"
                    />
                    <span className="text-xs font-bold text-[#17132B] dark:text-white leading-snug">
                      {t.aiChat.consentCheckbox}
                    </span>
                  </label>
                </div>
              </div>
            </div>

            {/* Chat Thread Container */}
            <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] shadow-lavender flex flex-col overflow-hidden">
              <div className="p-4 sm:p-5 space-y-4 max-h-[58vh] min-h-[320px] overflow-y-auto">
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  return (
                    <div
                      key={msg.id}
                      className={`flex items-start gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      {!isUser && (
                        <div className="w-8 h-8 rounded-full overflow-hidden bg-gradient-to-br from-[#7C3AED] to-[#5B3DF5] p-0.5 shrink-0 mt-1 shadow-sm flex items-center justify-center">
                          {mascotFailed ? (
                            <Sparkles className="w-4 h-4 text-white" />
                          ) : (
                            <img
                              src={MASCOT_THUMB}
                              alt="AI"
                              referrerPolicy="no-referrer"
                              onError={() => setMascotFailed(true)}
                              className="w-full h-full object-cover rounded-full"
                            />
                          )}
                        </div>
                      )}

                      <div
                        className={`max-w-[88%] sm:max-w-[85%] rounded-2xl px-4 py-3 space-y-3 ${
                          isUser
                            ? 'bg-[#5B3DF5] text-white rounded-tr-md shadow-sm shadow-[#5B3DF5]/25'
                            : msg.isError
                              ? 'bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-950 dark:text-rose-200 rounded-tl-md'
                              : 'bg-[#F8F6FF] dark:bg-[#120E24] border border-[#EAE4FF] dark:border-[#2B244E] text-[#17132B] dark:text-[#EDE9FE] rounded-tl-md'
                        }`}
                      >
                        {/* Primary Answer */}
                        <p className="text-[14px] sm:text-[15px] leading-relaxed whitespace-pre-line break-words">
                          {msg.content}
                        </p>

                        {/* Extracted Facts from PDF (strictly separated from AI Explanation) */}
                        {!isUser && msg.extractedFacts && msg.extractedFacts.length > 0 && (
                          <div className="rounded-xl bg-white dark:bg-[#1B1636] border border-[#A7F3D0] dark:border-emerald-900/60 p-3 space-y-2">
                            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#059669] dark:text-[#34D399]">
                              <BookOpen className="w-3.5 h-3.5 shrink-0" />
                              <span>{t.aiChat.extractedFactsHeading}</span>
                            </div>
                            <ul className="space-y-1.5">
                              {msg.extractedFacts.map((item, idx) => (
                                <li
                                  key={idx}
                                  className="text-xs sm:text-sm text-[#2E274A] dark:text-[#DDD6FE] leading-relaxed flex items-start justify-between gap-2"
                                >
                                  <span className="break-words">• {item.fact}</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void handleJumpToCitation(item.documentName, item.page);
                                    }}
                                    className="shrink-0 px-2 py-0.5 rounded-full bg-[#EFEAFF] dark:bg-[#28204F] text-[#5B3DF5] dark:text-[#DDD6FE] text-[11px] font-bold hover:bg-[#E4DCFF] transition whitespace-nowrap"
                                  >
                                    {t.page} {item.page}
                                  </button>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* AI Explanation (clearly distinguished from extracted facts) */}
                        {!isUser && msg.explanation && (
                          <div className="rounded-xl bg-white/90 dark:bg-[#1B1636]/90 border border-[#EAE4FF] dark:border-[#2C2552] p-3 space-y-1">
                            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#5B3DF5] dark:text-[#A78BFA]">
                              <Sparkles className="w-3.5 h-3.5 shrink-0" />
                              <span>{t.aiChat.aiExplanationHeading}</span>
                            </div>
                            <p className="text-xs sm:text-sm text-[#4C4370] dark:text-[#DDD6FE] leading-relaxed whitespace-pre-line">
                              {msg.explanation}
                            </p>
                          </div>
                        )}

                        {/* Page References Bar */}
                        {!isUser && msg.pageReferences && msg.pageReferences.length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            <p className="text-[11px] font-bold text-[#6B638C] dark:text-[#A69DC9]">
                              {t.aiChat.pageRefsHeading}
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {msg.pageReferences.map((ref, idx) => (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => {
                                    void handleJumpToCitation(ref.documentName, ref.page);
                                  }}
                                  title={ref.snippet || `${ref.documentName} — ${t.page} ${ref.page}`}
                                  className="min-h-[30px] px-2.5 py-1 rounded-full bg-[#EFEAFF] dark:bg-[#28204F] hover:bg-[#E4DCFF] dark:hover:bg-[#342A66] text-xs font-bold text-[#5B3DF5] dark:text-[#DDD6FE] inline-flex items-center gap-1.5 transition"
                                >
                                  <FileText className="w-3 h-3 shrink-0" />
                                  <span>
                                    {docs.length > 1 ? `${ref.documentName.slice(0, 16)} · ` : ''}
                                    {t.page} {ref.page}
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Large PDF Chunking Note */}
                        {!isUser && msg.chunkedNote && (
                          <p className="text-[11px] text-[#6B638C] dark:text-[#A69DC9] flex items-center gap-1.5">
                            <Info className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {t.aiChat.pagesAnalyzedNote} ({msg.chunkedNote.pagesAnalyzed}/{msg.chunkedNote.totalPages})
                            </span>
                          </p>
                        )}

                        {/* Copy & Read-Aloud Answer Actions */}
                        {!isUser && !msg.isWelcome && !msg.isError && (
                          <div className="pt-1 flex items-center justify-end gap-1">
                            {isSpeechSynthesisSupported() && (
                              <button
                                type="button"
                                onClick={() => handleToggleSpeakMessage(msg)}
                                aria-label={
                                  speakingMsgId === msg.id
                                    ? language === 'hi'
                                      ? 'आवाज़ रोकें'
                                      : 'Stop reading'
                                    : language === 'hi'
                                      ? 'उत्तर सुनें'
                                      : 'Listen to answer'
                                }
                                className={`min-h-[34px] px-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition ${
                                  speakingMsgId === msg.id
                                    ? 'bg-[#5B3DF5] text-white'
                                    : 'text-[#6B638C] dark:text-[#A69DC9] hover:bg-[#EFEAFF] dark:hover:bg-[#28204F]'
                                }`}
                              >
                                {speakingMsgId === msg.id ? (
                                  <>
                                    <Square className="w-3 h-3 fill-current" />
                                    <span>{language === 'hi' ? 'रोकें' : 'Stop'}</span>
                                  </>
                                ) : (
                                  <>
                                    <Volume2 className="w-3.5 h-3.5" />
                                    <span>{language === 'hi' ? 'सुनें' : 'Listen'}</span>
                                  </>
                                )}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                void handleCopyMessage(msg);
                              }}
                              className="min-h-[34px] px-2.5 rounded-xl text-xs font-bold text-[#6B638C] dark:text-[#A69DC9] hover:bg-[#EFEAFF] dark:hover:bg-[#28204F] inline-flex items-center gap-1.5 transition"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-[#10B981]" />
                                  <span>{t.copied}</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>{t.aiChat.copyAnswer}</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}

                        {/* Suggested Follow-up Questions */}
                        {!isUser && msg.followUpQuestions && msg.followUpQuestions.length > 0 && (
                          <div className="pt-2 border-t border-[#EAE4FF] dark:border-[#2B244E] space-y-2">
                            <p className="text-[11px] font-bold text-[#6B638C] dark:text-[#A69DC9]">
                              {t.aiChat.followUpsHeading}
                            </p>
                            <div className="flex flex-col gap-1.5">
                              {msg.followUpQuestions.map((fq, idx) => (
                                <button
                                  key={idx}
                                  type="button"
                                  disabled={sending}
                                  onClick={() => {
                                    void handleSendMessage(fq);
                                  }}
                                  className="text-left min-h-[38px] px-3 py-2 rounded-xl bg-white dark:bg-[#1B1636] border border-[#E6E0FA] dark:border-[#352C63] hover:border-[#5B3DF5] text-xs font-semibold text-[#17132B] dark:text-[#EDE9FE] transition disabled:opacity-50"
                                >
                                  {fq}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {/* Starter Suggested Questions (shown cleanly before first user question) */}
                {!hasUserMessages && !sending && (
                  <div className="pt-2 space-y-2.5">
                    <p className="text-xs font-bold text-[#6B638C] dark:text-[#A69DC9]">
                      {t.aiChat.suggestedHeading}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {t.aiChat.suggestedQuestions.map((q, idx) => (
                        <button
                          key={idx}
                          type="button"
                          disabled={!isOnline || sending || ocrRunning}
                          onClick={() => {
                            void handleSendMessage(q);
                          }}
                          className="text-left min-h-[42px] px-3.5 py-2 rounded-2xl border border-[#E6E0FA] dark:border-[#352C63] bg-[#F8F6FF] dark:bg-[#120E24] hover:border-[#5B3DF5] hover:bg-[#EFEAFF] dark:hover:bg-[#241E46] text-[13px] font-semibold text-[#17132B] dark:text-[#EDE9FE] active:scale-[0.99] transition disabled:opacity-40"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Typing & Processing Indicator */}
                {sending && (
                  <div className="flex items-start gap-2.5">
                    <div className="w-8 h-8 rounded-full overflow-hidden bg-gradient-to-br from-[#7C3AED] to-[#5B3DF5] p-0.5 shrink-0 mt-1 flex items-center justify-center">
                      {mascotFailed ? (
                        <Sparkles className="w-4 h-4 text-white" />
                      ) : (
                        <img
                          src={MASCOT_THUMB}
                          alt="AI"
                          referrerPolicy="no-referrer"
                          onError={() => setMascotFailed(true)}
                          className="w-full h-full object-cover rounded-full"
                        />
                      )}
                    </div>
                    <div className="rounded-2xl rounded-tl-md bg-[#F8F6FF] dark:bg-[#120E24] border border-[#EAE4FF] dark:border-[#2B244E] px-4 py-3 flex items-center gap-3">
                      <div className="flex items-center gap-1" aria-hidden="true">
                        <span className="w-2 h-2 rounded-full bg-[#5B3DF5] animate-bounce [animation-delay:0ms]" />
                        <span className="w-2 h-2 rounded-full bg-[#8B5CF6] animate-bounce [animation-delay:150ms]" />
                        <span className="w-2 h-2 rounded-full bg-[#C4B5FD] animate-bounce [animation-delay:300ms]" />
                      </div>
                      <span className="text-xs font-semibold text-[#544B7A] dark:text-[#C4B5FD]">
                        {t.aiChat.typingStatus}
                      </span>
                    </div>
                  </div>
                )}

                <div ref={chatEndRef} />
              </div>

              {/* Chat Input Composer */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendMessage();
                  if (chatInputRef.current) {
                    chatInputRef.current.style.height = 'auto';
                  }
                }}
                className="p-3 sm:p-4 border-t border-[#F0ECFF] dark:border-[#29224E] bg-[#F8F6FF]/85 dark:bg-[#141026]/85"
              >
                <div className="flex items-end gap-2">
                  <textarea
                    ref={chatInputRef}
                    value={input}
                    onChange={(e) => {
                      setInput(e.target.value);
                      e.target.style.height = 'auto';
                      e.target.style.height = `${Math.min(e.target.scrollHeight, 128)}px`;
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSendMessage();
                        if (chatInputRef.current) {
                          chatInputRef.current.style.height = 'auto';
                        }
                      }
                    }}
                    rows={1}
                    disabled={!isOnline || sending || ocrRunning || totalWords < 3}
                    placeholder={
                      !isOnline
                        ? language === 'hi'
                          ? 'AI चैट के लिए इंटरनेट से जुड़ें...'
                          : 'Reconnect to the internet to chat with AI...'
                        : t.aiChat.inputPlaceholder
                    }
                    aria-label={t.aiChat.inputPlaceholder}
                    className="flex-1 min-h-[46px] max-h-32 px-4 py-2.5 rounded-2xl bg-white dark:bg-[#1B1636] border border-[#E6E0FA] dark:border-[#352C63] text-sm sm:text-[15px] text-[#17132B] dark:text-white placeholder:text-[#8A82A8] focus:outline-none focus:ring-2 focus:ring-[#5B3DF5]/30 resize-none disabled:opacity-50"
                  />
                  {isSpeechRecognitionSupported() && (
                    <button
                      type="button"
                      disabled={!isOnline || sending || ocrRunning || totalWords < 3}
                      onClick={handleToggleVoiceInput}
                      aria-label={
                        listening
                          ? language === 'hi'
                            ? 'रिकॉर्डिंग रोकें'
                            : 'Stop listening'
                          : language === 'hi'
                            ? 'बोलकर सवाल पूछें'
                            : 'Ask by voice'
                      }
                      className={`min-h-[46px] min-w-[46px] rounded-full border flex items-center justify-center shrink-0 transition disabled:opacity-40 ${
                        listening
                          ? 'bg-rose-600 text-white border-rose-600 animate-pulse'
                          : 'bg-white dark:bg-[#1B1636] text-[#5B3DF5] dark:text-[#C4B5FD] border-[#E6E0FA] dark:border-[#352C63] hover:bg-[#EFEAFF] dark:hover:bg-[#241E46]'
                      }`}
                    >
                      {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={!isOnline || sending || ocrRunning || !input.trim() || totalWords < 3}
                    aria-label={t.aiChat.send}
                    className="min-h-[46px] px-4 sm:px-5 rounded-full bg-[#5B3DF5] hover:bg-[#4F32E0] text-white text-sm font-bold active:scale-[0.98] transition inline-flex items-center justify-center gap-2 disabled:opacity-40 shrink-0 whitespace-nowrap shadow-sm shadow-[#5B3DF5]/25"
                  >
                    {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span className="hidden sm:inline">{t.aiChat.send}</span>
                  </button>
                </div>
              </form>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
