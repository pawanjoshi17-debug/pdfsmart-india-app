import React, {useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookmarkCheck,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileText,
  History,
  KeyRound,
  Languages,
  Loader2,
  MessageCircle,
  MessageSquareText,
  RotateCcw,
  ScanText,
  Share2,
  ShieldCheck,
  Sparkles,
  Square,
  Tag,
  Trash2,
  Volume2,
  WifiOff,
  X,
} from 'lucide-react';
import {PDFDocument} from 'pdf-lib';
import {createWorker} from 'tesseract.js';
import {useApp} from '../../context/AppContext';
import {useOnlineStatus} from '../../hooks/usePWAInstall';
import {
  buildIcsContent,
  buildWhatsAppShareUrl,
  downloadIcsFile,
  extractEventCandidates,
  formatSummaryForWhatsApp,
  isSpeechSynthesisSupported,
  speakText,
  stopSpeaking,
} from '../../lib/aiActions';
import {
  canvasToBlob,
  downloadBlob,
  formatBytes,
  formatDate,
  shareOrDownloadBlob,
  stripExtension,
  validatePdfFile,
} from '../../lib/fileUtils';
import {
  extractPdfText,
  loadPdfDocument,
  PdfLoadError,
  renderPdfPageToCanvas,
  renderPdfPageToDataUrl,
} from '../../lib/pdfjs';
import {
  clearAllAiSummaryHistory,
  deleteAiSummaryHistory,
  listAiSummaryHistory,
  saveAiSummaryHistory,
} from '../../lib/storage';
import {AiSummaryHistoryRecord, AiSummaryReport, Language} from '../../types';
import {FileDropzone} from '../common/FileDropzone';

/**
 * Generates a crisp A4 PDF report supporting both English and Hindi (Devanagari) via high-DPI canvas rendering.
 */
async function buildSummaryReportPdf(
  report: AiSummaryReport,
  sourceFileName: string,
  labels: {
    summary: string;
    keyPoints: string;
    importantInfo: string;
    keywords: string;
  },
): Promise<{blob: Blob; pageCount: number}> {
  const width = 1240;
  const height = 1754; // A4 @ 150 DPI
  const pad = 80;
  const maxTextW = width - pad * 2;
  const maxY = height - 96;
  const canvases: HTMLCanvasElement[] = [];

  const createPageCanvas = (isFirst: boolean) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', {alpha: false});
    if (!ctx) throw new Error('Canvas unavailable');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    if (isFirst) {
      ctx.fillStyle = '#17132B';
      ctx.fillRect(0, 0, width, 175);
      ctx.fillStyle = '#5B3DF5';
      ctx.fillRect(0, 175, width, 10);

      ctx.fillStyle = '#C4B5FD';
      ctx.font = '700 24px "Inter", "Noto Sans Devanagari", sans-serif';
      ctx.fillText('PDFSmart India · AI Document Summary Report', pad, 62);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 34px "Inter", "Noto Sans Devanagari", sans-serif';
      const headerTitle = report.title.length > 52 ? `${report.title.slice(0, 52)}...` : report.title;
      ctx.fillText(headerTitle, pad, 114);

      ctx.fillStyle = '#DDD6FE';
      ctx.font = '500 20px "Inter", "Noto Sans Devanagari", sans-serif';
      ctx.fillText(`${report.documentType}  ·  ${sourceFileName}  ·  ${new Date().toLocaleDateString()}`, pad, 152);
    } else {
      ctx.fillStyle = '#5B3DF5';
      ctx.fillRect(0, 0, width, 10);
      ctx.fillStyle = '#6B638C';
      ctx.font = '600 18px "Inter", "Noto Sans Devanagari", sans-serif';
      ctx.fillText(`PDFSmart India · ${report.title.slice(0, 48)}`, pad, 52);
    }

    canvases.push(canvas);
    return ctx;
  };

  let ctx = createPageCanvas(true);
  let y = 235;

  const ensureSpace = (needed: number) => {
    if (y + needed > maxY) {
      ctx = createPageCanvas(false);
      y = 105;
    }
  };

  const drawWrapped = (text: string, font: string, color: string, lineHeight: number, indent = 0) => {
    ctx.font = font;
    ctx.fillStyle = color;
    const words = text.split(/\s+/);
    let line = '';
    const limitW = maxTextW - indent;

    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > limitW && line) {
        ensureSpace(lineHeight);
        ctx.font = font;
        ctx.fillStyle = color;
        ctx.fillText(line, pad + indent, y);
        y += lineHeight;
        line = word;
      } else {
        line = test;
      }
    }
    if (line) {
      ensureSpace(lineHeight);
      ctx.font = font;
      ctx.fillStyle = color;
      ctx.fillText(line, pad + indent, y);
      y += lineHeight;
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(88);
    y += 14;
    ctx.fillStyle = '#5B3DF5';
    ctx.font = '800 24px "Inter", "Noto Sans Devanagari", sans-serif';
    ctx.fillText(title, pad, y);
    y += 12;
    ctx.fillStyle = '#E6E0FA';
    ctx.fillRect(pad, y, maxTextW, 2);
    y += 32;
  };

  drawSectionHeading(labels.summary);
  drawWrapped(report.summary, '500 23px "Inter", "Noto Sans Devanagari", sans-serif', '#17132B', 34);

  if (report.keyPoints.length > 0) {
    drawSectionHeading(labels.keyPoints);
    for (const pt of report.keyPoints) {
      drawWrapped(`•  ${pt}`, '500 22px "Inter", "Noto Sans Devanagari", sans-serif', '#2E274A', 32, 8);
      y += 6;
    }
  }

  if (report.importantInfo.length > 0) {
    drawSectionHeading(labels.importantInfo);
    for (const info of report.importantInfo) {
      drawWrapped(
        `${info.label}: ${info.value}`,
        '600 22px "Inter", "Noto Sans Devanagari", sans-serif',
        '#17132B',
        32,
        8,
      );
      y += 4;
    }
  }

  if (report.keywords.length > 0) {
    drawSectionHeading(labels.keywords);
    drawWrapped(
      report.keywords.join('   ·   '),
      '600 21px "Inter", "Noto Sans Devanagari", sans-serif',
      '#4C4370',
      32,
    );
  }

  const pdfDoc = await PDFDocument.create();
  for (let i = 0; i < canvases.length; i++) {
    const c = canvases[i];
    const cctx = c.getContext('2d');
    if (cctx) {
      cctx.fillStyle = '#6B638C';
      cctx.font = '500 18px "Inter", sans-serif';
      cctx.fillText(`Generated with PDFSmart India — Page ${i + 1} of ${canvases.length}`, pad, height - 42);
    }
    const jpgBlob = await canvasToBlob(c, 'image/jpeg', 0.92);
    const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
    const page = pdfDoc.addPage([595.28, 841.89]);
    const embedded = await pdfDoc.embedJpg(jpgBytes);
    page.drawImage(embedded, {x: 0, y: 0, width: 595.28, height: 841.89});
  }
  const pdfBytes = await pdfDoc.save();
  return {blob: new Blob([new Uint8Array(pdfBytes)], {type: 'application/pdf'}), pageCount: canvases.length};
}

export const AiSummaryScreen: React.FC = () => {
  const {
    t,
    language,
    setActiveTab,
    addRecentFile,
    folders,
    createFolder,
    pendingAiFile,
    clearPendingAiFile,
    aiMode,
    setAiMode,
  } = useApp();
  const isOnline = useOnlineStatus();

  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [previewPage, setPreviewPage] = useState(1);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [extractedText, setExtractedText] = useState('');
  const [pasteMode, setPasteMode] = useState(false);
  const [needsOcr, setNeedsOcr] = useState(false);
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrLang, setOcrLang] = useState<'eng' | 'hin' | 'eng+hin'>(language === 'hi' ? 'eng+hin' : 'eng');
  const [analyzing, setAnalyzing] = useState(false);
  const [report, setReport] = useState<AiSummaryReport | null>(null);
  const [reportLang, setReportLang] = useState<Language>(language);
  const [truncatedWarning, setTruncatedWarning] = useState<string | null>(null);
  const [consentGranted, setConsentGranted] = useState(false);
  const [highlightConsent, setHighlightConsent] = useState(false);
  const [pendingPasswordPdf, setPendingPasswordPdf] = useState<{file: File; bytes: ArrayBuffer} | null>(null);
  const [pdfPassword, setPdfPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Full PDF preview modal
  const [showFullPdfModal, setShowFullPdfModal] = useState(false);
  const [modalPageUrl, setModalPageUrl] = useState<string | null>(null);
  const [modalPage, setModalPage] = useState(1);
  const [modalLoading, setModalLoading] = useState(false);

  // Save to Folder modal state
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [selectedFolder, setSelectedFolder] = useState<string>(folders[0] || 'Work');
  const [newFolderName, setNewFolderName] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Offline AI Summary History & Smart Actions state
  const [historyItems, setHistoryItems] = useState<AiSummaryHistoryRecord[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [historyViewName, setHistoryViewName] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [showCalendarModal, setShowCalendarModal] = useState(false);
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventDesc, setEventDesc] = useState('');

  const pdfBytesRef = useRef<ArrayBuffer | null>(null);
  const pdfPasswordRef = useRef<string | undefined>(undefined);
  const ocrCancelledRef = useRef(false);
  const consentCardRef = useRef<HTMLDivElement>(null);
  const reportsCacheRef = useRef<Partial<Record<Language, AiSummaryReport>>>({});
  const summaryReqIdRef = useRef(0);
  const lastAutoLangRef = useRef<Language>(language);
  const activeHistoryIdRef = useRef<string | null>(null);

  useEffect(() => {
    void listAiSummaryHistory().then((items) => setHistoryItems(items));
    const onCleared = () => {
      setHistoryItems([]);
      activeHistoryIdRef.current = null;
      setShowHistory(false);
    };
    window.addEventListener('pdfsmart:ai-history-cleared', onCleared);
    return () => {
      window.removeEventListener('pdfsmart:ai-history-cleared', onCleared);
      ocrCancelledRef.current = true;
      pdfBytesRef.current = null;
      pdfPasswordRef.current = undefined;
      summaryReqIdRef.current += 1;
      stopSpeaking();
    };
  }, []);

  const loadPdfForSummary = async (selected: File, existingBytes?: ArrayBuffer, password?: string) => {
    summaryReqIdRef.current += 1;
    reportsCacheRef.current = {};
    activeHistoryIdRef.current = null;
    stopSpeaking();
    setIsSpeaking(false);
    setHistoryViewName(null);
    setShowHistory(false);
    setError(null);
    setReport(null);
    setNeedsOcr(false);
    setSavedNotice(null);
    setTruncatedWarning(null);
    setPasteMode(false);

    if (!existingBytes) {
      const check = await validatePdfFile(selected);
      if (!check.valid) {
        setError(t[check.errorKey as keyof typeof t] as string);
        return;
      }
    }

    try {
      const bytes = existingBytes ?? (await selected.arrayBuffer());
      const doc = await loadPdfDocument(bytes, password);
      const count = doc.numPages;
      const thumb = await renderPdfPageToDataUrl(doc, 1, 1.0);
      const {text} = await extractPdfText(doc, 25);
      await doc.destroy();

      pdfBytesRef.current = bytes;
      pdfPasswordRef.current = password;
      setPendingPasswordPdf(null);
      setPdfPassword('');
      setFile(selected);
      setPageCount(count);
      setPreviewPage(1);
      setPreviewUrl(thumb);
      setExtractedText(text);
      setNeedsOcr(text.trim().length < 25);
      if (count > 25) {
        setTruncatedWarning(
          language === 'hi'
            ? `इस PDF में ${count} पेज हैं। AI सारांश के लिए पहले 25 पेजों का टेक्स्ट पढ़ा गया है।`
            : `This PDF has ${count} pages. Text from the first 25 pages was extracted for AI Summary.`,
        );
      }
    } catch (err) {
      if (err instanceof PdfLoadError && err.kind === 'password_required') {
        const bytes = existingBytes ?? (await selected.arrayBuffer());
        setPendingPasswordPdf({file: selected, bytes});
        setError(null);
      } else if (err instanceof PdfLoadError && err.kind === 'incorrect_password') {
        setError(t.errWrongPassword);
      } else {
        setError(t.errCorruptedPdf);
      }
    }
  };

  const handleSubmitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingPasswordPdf || !pdfPassword.trim()) return;
    await loadPdfForSummary(pendingPasswordPdf.file, pendingPasswordPdf.bytes, pdfPassword);
  };

  useEffect(() => {
    if (pendingAiFile) {
      const f = pendingAiFile;
      clearPendingAiFile();
      void loadPdfForSummary(f);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingAiFile]);

  const changePreviewPage = async (nextPage: number) => {
    if (!pdfBytesRef.current || nextPage < 1 || nextPage > pageCount) return;
    setPreviewPage(nextPage);
    try {
      const doc = await loadPdfDocument(pdfBytesRef.current, pdfPasswordRef.current);
      setPreviewUrl(await renderPdfPageToDataUrl(doc, nextPage, 1.0));
      await doc.destroy();
    } catch {
      setError(t.errReadFailed);
    }
  };

  const openFullPdfViewer = async () => {
    if (!file || !pdfBytesRef.current) {
      if (report) {
        await handleDownloadReport();
      }
      return;
    }
    setShowFullPdfModal(true);
    setModalPage(previewPage);
    setModalLoading(true);
    try {
      const doc = await loadPdfDocument(pdfBytesRef.current, pdfPasswordRef.current);
      setModalPageUrl(await renderPdfPageToDataUrl(doc, previewPage, 1.45));
      await doc.destroy();
    } catch {
      setModalPageUrl(previewUrl);
    } finally {
      setModalLoading(false);
    }
  };

  const changeModalPage = async (nextPage: number) => {
    if (!pdfBytesRef.current || nextPage < 1 || nextPage > pageCount) return;
    setModalPage(nextPage);
    setModalLoading(true);
    try {
      const doc = await loadPdfDocument(pdfBytesRef.current, pdfPasswordRef.current);
      setModalPageUrl(await renderPdfPageToDataUrl(doc, nextPage, 1.45));
      await doc.destroy();
    } catch {
      setError(t.errReadFailed);
    } finally {
      setModalLoading(false);
    }
  };

  const handleRunLocalOcr = async () => {
    if (!pdfBytesRef.current) return;
    ocrCancelledRef.current = false;
    setOcrRunning(true);
    setError(null);
    try {
      const doc = await loadPdfDocument(pdfBytesRef.current, pdfPasswordRef.current);
      const worker = await createWorker(ocrLang);
      const pagesToOcr = Math.min(doc.numPages, 8);
      const chunks: string[] = [];
      for (let p = 1; p <= pagesToOcr; p++) {
        if (ocrCancelledRef.current) break;
        const {canvas} = await renderPdfPageToCanvas(doc, p, 1.8);
        const {data} = await worker.recognize(canvas);
        if (data.text?.trim()) {
          chunks.push(`[Page ${p}]\n${data.text.trim()}`);
        }
      }
      await worker.terminate();
      await doc.destroy();
      if (ocrCancelledRef.current) {
        setError(t.errCancelled);
        return;
      }
      const combined = chunks.join('\n\n');
      setExtractedText(combined);
      setNeedsOcr(combined.trim().length < 20);
      if (combined.trim().length < 20) {
        setError(t.ocr.emptyResult);
      }
    } catch {
      setError(t.errGeneric);
    } finally {
      setOcrRunning(false);
    }
  };

  const handleGenerateSummary = async (overrideLang?: Language) => {
    const targetLang = overrideLang ?? language;
    const text = extractedText.trim();

    if (overrideLang) {
      const cached = reportsCacheRef.current[targetLang];
      if (cached) {
        setError(null);
        setReport(cached);
        setReportLang(targetLang);
        return;
      }
    }

    if (!isOnline) {
      setError(
        targetLang === 'hi'
          ? 'AI दस्तावेज़ सारांश के लिए सक्रिय इंटरनेट कनेक्शन आवश्यक है। कृपया ऑनलाइन होने पर दोबारा प्रयास करें।'
          : 'AI Document Summary requires an active internet connection. Local PDF tools remain available offline.',
      );
      return;
    }
    if (!consentGranted) {
      setHighlightConsent(true);
      setError(
        targetLang === 'hi'
          ? 'कृपया आगे बढ़ने से पहले दस्तावेज़ का टेक्स्ट Gemini AI को भेजने की सहमति दें।'
          : 'Please tick the consent box before sending extracted text to Gemini AI.',
      );
      consentCardRef.current?.scrollIntoView({behavior: 'smooth', block: 'center'});
      return;
    }
    if (text.length < 15) {
      setError(t.aiSummary.noTextLayer);
      return;
    }

    if (!overrideLang) {
      reportsCacheRef.current = {};
      activeHistoryIdRef.current = null;
    }
    const reqId = ++summaryReqIdRef.current;

    stopSpeaking();
    setIsSpeaking(false);
    setError(null);
    setSavedNotice(null);
    setHighlightConsent(false);
    setAnalyzing(true);
    try {
      const res = await fetch('/api/ai-summary', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          text: text.slice(0, 55000),
          fileName: file?.name || 'Document_Notes.pdf',
          language: targetLang,
          consentGranted: true,
        }),
      });
      const data = await res.json().catch(() => null);
      if (reqId !== summaryReqIdRef.current) return;
      if (!res.ok || !data) {
        setError(data?.error || t.errGeneric);
        return;
      }
      const nextReport = data as AiSummaryReport;
      reportsCacheRef.current[targetLang] = nextReport;
      setReport(nextReport);
      setReportLang(targetLang);

      // Persist summary offline in IndexedDB so users can re-open it later without calling Gemini again
      const now = Date.now();
      const historyId = activeHistoryIdRef.current || `ai_${now}_${Math.random().toString(36).slice(2, 7)}`;
      activeHistoryIdRef.current = historyId;
      const existing = historyItems.find((h) => h.id === historyId);
      const record: AiSummaryHistoryRecord = {
        id: historyId,
        fileName: file?.name || historyViewName || 'Document_Notes.pdf',
        fileSize: file?.size ?? existing?.fileSize ?? 0,
        pageCount: pageCount || existing?.pageCount || 1,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        primaryLang: existing?.primaryLang ?? targetLang,
        reports: {...reportsCacheRef.current},
      };
      void saveAiSummaryHistory(record).then(() => {
        setHistoryItems((prev) => [record, ...prev.filter((h) => h.id !== record.id)].slice(0, 25));
      });

      if (data.meta?.truncated) {
        setTruncatedWarning(
          targetLang === 'hi'
            ? 'दस्तावेज़ का टेक्स्ट बड़ा होने के कारण पहले 55,000 अक्षरों का विश्लेषण किया गया है।'
            : 'Document text exceeded the single-request limit; the first 55,000 characters were analyzed.',
        );
      }
    } catch {
      if (reqId !== summaryReqIdRef.current) return;
      setError(t.errGeneric);
    } finally {
      if (reqId === summaryReqIdRef.current) {
        setAnalyzing(false);
      }
    }
  };

  // Auto-switch (from cache) or regenerate the displayed AI summary when the user flips EN <-> हिन्दी
  useEffect(() => {
    if (language === lastAutoLangRef.current) return;
    lastAutoLangRef.current = language;
    stopSpeaking();
    setIsSpeaking(false);
    if (!report || reportLang === language) return;

    const cached = reportsCacheRef.current[language];
    if (cached) {
      setError(null);
      setReport(cached);
      setReportLang(language);
      return;
    }

    if (consentGranted && isOnline && extractedText.trim().length >= 15) {
      void handleGenerateSummary(language);
    }
  }, [language, report, reportLang, consentGranted, isOnline, extractedText]);

  const handleWhatsAppShare = () => {
    if (!report) return;
    const srcName = file?.name || historyViewName || 'Document.pdf';
    const message = formatSummaryForWhatsApp(report, srcName, reportLang);
    window.open(buildWhatsAppShareUrl(message), '_blank', 'noopener,noreferrer');
  };

  const handleToggleSpeak = () => {
    if (!report) return;
    if (isSpeaking) {
      stopSpeaking();
      setIsSpeaking(false);
      return;
    }
    const speechText = [
      report.title,
      report.summary,
      ...report.keyPoints.slice(0, 6),
    ]
      .filter(Boolean)
      .join('. ');
    const started = speakText(speechText, reportLang, () => setIsSpeaking(false));
    if (started) {
      setIsSpeaking(true);
    } else {
      setError(
        language === 'hi'
          ? 'इस ब्राउज़र में वॉइस रीड-अलाउड समर्थित नहीं है।'
          : 'Voice read-aloud is not supported in this browser.',
      );
    }
  };

  const handleOpenCalendarModal = () => {
    if (!report) return;
    const candidates = extractEventCandidates(report);
    const defaultDate = candidates[0]?.dateIso || new Date().toISOString().slice(0, 10);
    setEventTitle(report.title.slice(0, 100));
    setEventDate(defaultDate);
    setEventDesc(report.summary.slice(0, 500));
    setShowCalendarModal(true);
  };

  const handleExportIcs = () => {
    if (!eventDate) return;
    const ics = buildIcsContent({
      title: eventTitle || report?.title || 'PDFSmart Reminder',
      dateIso: eventDate,
      description: eventDesc,
    });
    downloadIcsFile(ics, eventTitle || file?.name || 'reminder');
    setShowCalendarModal(false);
    setSavedNotice(
      language === 'hi'
        ? 'कैलेंडर रिमाइंडर (.ics) डाउनलोड हो गया — इसे कैलेंडर में खोलकर जोड़ें।'
        : 'Calendar reminder (.ics) downloaded — open it to add to your phone calendar.',
    );
  };

  const handleOpenHistoryItem = (item: AiSummaryHistoryRecord) => {
    stopSpeaking();
    setIsSpeaking(false);
    const chosenLang: Language = item.reports[language]
      ? language
      : item.reports[item.primaryLang]
        ? item.primaryLang
        : item.reports.en
          ? 'en'
          : 'hi';
    const chosenReport = item.reports[chosenLang];
    if (!chosenReport) return;

    summaryReqIdRef.current += 1;
    reportsCacheRef.current = {...item.reports};
    activeHistoryIdRef.current = item.id;
    pdfBytesRef.current = null;
    setFile(null);
    setPageCount(item.pageCount);
    setPreviewUrl(null);
    setExtractedText('');
    setPasteMode(false);
    setNeedsOcr(false);
    setHistoryViewName(item.fileName);
    setReport(chosenReport);
    setReportLang(chosenLang);
    setError(null);
    setSavedNotice(null);
    setTruncatedWarning(null);
    setShowHistory(false);
  };

  const handleDeleteHistoryItem = async (id: string) => {
    await deleteAiSummaryHistory(id);
    setHistoryItems((prev) => prev.filter((h) => h.id !== id));
    if (activeHistoryIdRef.current === id) {
      activeHistoryIdRef.current = null;
    }
  };

  const handleClearHistory = async () => {
    await clearAllAiSummaryHistory();
    setHistoryItems([]);
    activeHistoryIdRef.current = null;
  };

  const buildReportBlob = async (): Promise<{blob: Blob; name: string; pageCount: number} | null> => {
    if (!report) return null;
    const srcName = file?.name || historyViewName || 'Notes.pdf';
    const built = await buildSummaryReportPdf(report, srcName, {
      summary: t.aiSummary.summaryHeading,
      keyPoints: t.aiSummary.keyPointsHeading,
      importantInfo: t.aiSummary.importantInfoHeading,
      keywords: t.aiSummary.keywordsHeading,
    });
    const name = `${stripExtension(srcName)}_AI_Summary.pdf`;
    return {blob: built.blob, name, pageCount: built.pageCount};
  };

  const handleDownloadReport = async () => {
    try {
      const built = await buildReportBlob();
      if (!built) return;
      downloadBlob(built.blob, built.name);
      await addRecentFile({
        name: built.name,
        toolId: 'ai-summary',
        mimeType: 'application/pdf',
        size: built.blob.size,
        pageCount: built.pageCount,
        blob: built.blob,
      });
    } catch {
      setError(t.errGeneric);
    }
  };

  const handleSharePdf = async () => {
    try {
      const built = await buildReportBlob();
      if (built) {
        await shareOrDownloadBlob(built.blob, built.name);
      } else if (file) {
        await shareOrDownloadBlob(file, file.name);
      }
    } catch {
      setError(t.errGeneric);
    }
  };

  const handleSaveToFolder = async () => {
    if (!report) return;
    try {
      const targetFolder = selectedFolder || folders[0] || 'Work';
      const built = await buildReportBlob();
      if (!built) return;
      await addRecentFile({
        name: built.name,
        toolId: 'ai-summary',
        mimeType: 'application/pdf',
        size: built.blob.size,
        pageCount: built.pageCount,
        folder: targetFolder,
        blob: built.blob,
      });
      setShowFolderModal(false);
      setSavedNotice(`${t.aiSummary.savedToFolder}: ${targetFolder}`);
    } catch {
      setError(t.errGeneric);
    }
  };

  const handleCreateFolder = () => {
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    createFolder(trimmed);
    setSelectedFolder(trimmed);
    setNewFolderName('');
  };

  const handleCopySummary = async () => {
    if (!report) return;
    const text = [
      report.title,
      '',
      report.summary,
      '',
      ...report.keyPoints.map((p) => `• ${p}`),
      '',
      ...report.importantInfo.map((f) => `${f.label}: ${f.value}`),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      // Ignore
    }
  };

  const resetAll = () => {
    ocrCancelledRef.current = true;
    summaryReqIdRef.current += 1;
    reportsCacheRef.current = {};
    activeHistoryIdRef.current = null;
    stopSpeaking();
    setIsSpeaking(false);
    setHistoryViewName(null);
    setFile(null);
    setPageCount(0);
    setPreviewUrl(null);
    setExtractedText('');
    setPasteMode(false);
    setNeedsOcr(false);
    setReport(null);
    setTruncatedWarning(null);
    setConsentGranted(false);
    setHighlightConsent(false);
    setPendingPasswordPdf(null);
    setPdfPassword('');
    setError(null);
    setSavedNotice(null);
    setShowFullPdfModal(false);
    setShowCalendarModal(false);
    pdfBytesRef.current = null;
    pdfPasswordRef.current = undefined;
  };

  const wordCount = extractedText.trim() ? extractedText.trim().split(/\s+/).length : 0;

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-28 md:pb-14 space-y-5 overflow-x-clip">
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
              {file ? (
                <div className="mt-1 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EFEAFF] dark:bg-[#28204F] text-[11px] font-semibold text-[#5B3DF5] dark:text-[#DDD6FE] max-w-full">
                  <FileText className="w-3 h-3 shrink-0" />
                  <span className="truncate max-w-[170px] sm:max-w-[260px]">{file.name}</span>
                  <span className="tabular-nums opacity-75 shrink-0">· {formatBytes(file.size)}</span>
                </div>
              ) : (
                <p className="text-xs text-[#6B638C] dark:text-[#A69DC9] truncate">{t.aiSummary.subtitle}</p>
              )}
            </div>
          </div>

          {(file || pasteMode || report) && (
            <button
              type="button"
              onClick={resetAll}
              aria-label={t.reset}
              className="min-h-[38px] px-3 rounded-full bg-white dark:bg-[#1B1636] border border-[#EDE8FF] dark:border-[#2C2552] shadow-lavender text-[#4C4370] dark:text-[#DDD6FE] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 hover:bg-[#EFEAFF] dark:hover:bg-[#27204B] transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.reset}</span>
            </button>
          )}
        </div>

        {/* Clean Segmented Pill Tabs */}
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

        {/* Offline AI Summary History Toggle */}
        {historyItems.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                className="min-h-[38px] px-3.5 rounded-full bg-white dark:bg-[#1B1636] border border-[#E6E0FA] dark:border-[#352C63] shadow-lavender text-xs font-bold text-[#5B3DF5] dark:text-[#C4B5FD] inline-flex items-center gap-1.5 hover:bg-[#EFEAFF] dark:hover:bg-[#27204B] transition"
              >
                <History className="w-3.5 h-3.5" />
                <span>
                  {language === 'hi'
                    ? `सेव सारांश (${historyItems.length})`
                    : `Saved Summaries (${historyItems.length})`}
                </span>
              </button>
              {showHistory && (
                <button
                  type="button"
                  onClick={() => {
                    void handleClearHistory();
                  }}
                  className="min-h-[34px] px-3 rounded-full text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  {language === 'hi' ? 'सभी हटाएँ' : 'Clear All'}
                </button>
              )}
            </div>

            {showHistory && (
              <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-3 space-y-2 max-h-72 overflow-y-auto shadow-lavender">
                {historyItems.map((item) => {
                  const previewReport = item.reports[language] || item.reports[item.primaryLang] || item.reports.en || item.reports.hi;
                  if (!previewReport) return null;
                  const langs = Object.keys(item.reports).map((l) => l.toUpperCase()).join(' · ');
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[#F0ECFF] dark:border-[#2B244E] bg-[#F8F6FF] dark:bg-[#120E24] p-3 flex items-start justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenHistoryItem(item)}
                        className="text-left min-w-0 flex-1"
                      >
                        <p className="text-xs font-extrabold text-[#17132B] dark:text-white truncate">
                          {previewReport.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#6B638C] dark:text-[#A69DC9] truncate">
                          {item.fileName} · {langs} · {formatDate(item.updatedAt, language)}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void handleDeleteHistoryItem(item.id);
                        }}
                        aria-label={t.delete}
                        className="min-h-[34px] min-w-[34px] rounded-full text-[#9E96BA] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {!isOnline && (
        <div
          role="status"
          className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/35 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-amber-950 dark:text-amber-200"
        >
          <WifiOff className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <span>
            {language === 'hi'
              ? 'आप अभी ऑफ़लाइन हैं। AI दस्तावेज़ सारांश ऑफ़लाइन काम नहीं करता — कृपया इंटरनेट से जुड़ें। आपके 16 स्थानीय PDF टूल ऑफ़लाइन उपलब्ध हैं।'
              : 'You are currently offline. AI Document Summary requires an active internet connection and cannot run offline. Your 16 local PDF tools remain available offline.'}
          </span>
        </div>
      )}

      {truncatedWarning && (
        <div
          role="status"
          className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/35 px-4 py-3 flex items-start justify-between gap-2.5 text-xs sm:text-sm text-amber-950 dark:text-amber-200"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>{truncatedWarning}</span>
          </div>
          <button
            type="button"
            onClick={() => setTruncatedWarning(null)}
            aria-label={t.close}
            className="p-1 rounded-full hover:bg-amber-100 dark:hover:bg-amber-900/40 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-rose-950 dark:text-rose-200"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {savedNotice && (
        <div
          role="status"
          className="rounded-2xl border border-[#A7F3D0] dark:border-emerald-900/60 bg-[#ECFDF5] dark:bg-[#0B2E24] px-4 py-3 flex items-center gap-2.5 text-sm font-semibold text-[#059669] dark:text-[#34D399]"
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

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
                <h2 className="text-base font-bold text-[#17132B] dark:text-white">{t.aiChat.passwordTitle}</h2>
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

      {/* Upload or Paste Entry */}
      {!file && !pasteMode && !report ? (
        <div className="space-y-4">
          <FileDropzone
            accept="application/pdf,.pdf"
            label={t.aiSummary.selectPdf}
            onFilesSelected={(files) => {
              if (files[0]) void loadPdfForSummary(files[0]);
            }}
          />

          <div className="text-center">
            <button
              type="button"
              onClick={() => setPasteMode(true)}
              className="min-h-[42px] px-5 rounded-full text-xs sm:text-sm font-bold text-[#5B3DF5] dark:text-[#C4B5FD] bg-white dark:bg-[#1B1636] hover:bg-[#EFEAFF] dark:hover:bg-[#27204B] border border-[#E6E0FA] dark:border-[#2C2552] shadow-lavender transition"
            >
              {t.aiSummary.orPasteText}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Document Preview */}
          {(file || pasteMode) && (
          <section className="lg:col-span-5 rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-4 sm:p-5 shadow-lavender space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-bold text-[#17132B] dark:text-white">
                {t.aiSummary.docPreview}
              </h2>
              {file && (
                <span className="text-xs font-semibold text-[#6B638C] dark:text-[#A69DC9] tabular-nums">
                  {formatBytes(file.size)} · {pageCount} {t.pages}
                </span>
              )}
            </div>

            {file && previewUrl ? (
              <div className="space-y-3">
                <div className="rounded-2xl bg-[#F8F6FF] dark:bg-[#120E24] border border-[#EAE4FF] dark:border-[#2B244E] p-3 flex items-center justify-center">
                  <img
                    src={previewUrl}
                    alt={`${file.name} preview`}
                    className="max-h-[320px] w-auto object-contain rounded-xl shadow-lavender"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-[#5B3DF5] dark:text-[#A78BFA] shrink-0" />
                    <span className="text-sm font-bold text-[#17132B] dark:text-white truncate">{file.name}</span>
                  </div>

                  {pageCount > 1 && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={previewPage <= 1}
                        onClick={() => {
                          void changePreviewPage(previewPage - 1);
                        }}
                        aria-label={language === 'hi' ? 'पिछला पेज' : 'Previous page'}
                        className="min-h-[36px] min-w-[36px] rounded-full border border-[#E6E0FA] dark:border-[#352C63] flex items-center justify-center disabled:opacity-30 text-[#4C4370] dark:text-[#DDD6FE]"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="text-xs font-bold px-2 tabular-nums text-[#17132B] dark:text-white">
                        {previewPage}/{pageCount}
                      </span>
                      <button
                        type="button"
                        disabled={previewPage >= pageCount}
                        onClick={() => {
                          void changePreviewPage(previewPage + 1);
                        }}
                        aria-label={language === 'hi' ? 'अगला पेज' : 'Next page'}
                        className="min-h-[36px] min-w-[36px] rounded-full border border-[#E6E0FA] dark:border-[#352C63] flex items-center justify-center disabled:opacity-30 text-[#4C4370] dark:text-[#DDD6FE]"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                <p className="text-xs text-[#6B638C] dark:text-[#A69DC9] tabular-nums">
                  {wordCount} {t.aiSummary.wordsExtracted}
                </p>

                {needsOcr && (
                  <div className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-3.5 space-y-2.5">
                    <p className="text-xs text-amber-950 dark:text-amber-200 leading-relaxed">
                      {t.aiSummary.noTextLayer}
                    </p>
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
                          className={`min-h-[36px] px-2 rounded-full text-[11px] font-bold border transition whitespace-nowrap ${
                            ocrLang === opt.id
                              ? 'bg-[#5B3DF5] text-white border-[#5B3DF5]'
                              : 'bg-white dark:bg-[#1B1636] text-[#4C4370] dark:text-[#DDD6FE] border-amber-200 dark:border-[#352C63]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={ocrRunning}
                        onClick={() => {
                          void handleRunLocalOcr();
                        }}
                        className="flex-1 min-h-[42px] px-4 rounded-full bg-amber-500 text-white text-xs font-bold hover:bg-amber-600 inline-flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        {ocrRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanText className="w-4 h-4" />}
                        <span>{ocrRunning ? t.processing : t.aiSummary.runLocalOcr}</span>
                      </button>
                      {ocrRunning && (
                        <button
                          type="button"
                          onClick={() => {
                            ocrCancelledRef.current = true;
                          }}
                          className="min-h-[42px] px-3.5 rounded-full border border-amber-300 dark:border-amber-800 text-xs font-bold text-amber-900 dark:text-amber-200"
                        >
                          {t.cancel}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <textarea
                  value={extractedText}
                  onChange={(e) => setExtractedText(e.target.value)}
                  rows={10}
                  placeholder={t.aiSummary.pastePlaceholder}
                  className="w-full rounded-2xl border border-[#E6E0FA] dark:border-[#352C63] bg-[#F8F6FF] dark:bg-[#120E24] p-3.5 text-sm text-[#17132B] dark:text-white leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#5B3DF5]/30"
                />
                <p className="text-xs text-[#6B638C] dark:text-[#A69DC9] tabular-nums">
                  {wordCount} {t.aiSummary.wordsExtracted}
                </p>
              </div>
            )}

            <div
              ref={consentCardRef}
              className={`rounded-2xl border p-3.5 space-y-2.5 transition ${
                consentGranted
                  ? 'border-[#A7F3D0] dark:border-emerald-900/60 bg-[#ECFDF5] dark:bg-[#0B2E24]/70'
                  : highlightConsent
                    ? 'border-[#5B3DF5] bg-[#EFEAFF] dark:bg-[#28204F] ring-2 ring-[#5B3DF5]/30'
                    : 'bg-[#F8F6FF] dark:bg-[#120E24] border-[#EAE4FF] dark:border-[#2B244E]'
              }`}
            >
              <div className="flex items-start gap-2.5 text-xs text-[#544B7A] dark:text-[#C4B5FD]">
                <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                <span className="leading-relaxed">{t.aiSummary.consentNote}</span>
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
                  {language === 'hi'
                    ? 'मैं समझता/समझती हूँ और इस AI सारांश के लिए अपलोड किए गए PDF का निकाला गया टेक्स्ट Gemini AI को भेजने की सहमति देता/देती हूँ।'
                    : 'I understand and consent to sending extracted text from the uploaded PDF to Gemini AI to generate this summary.'}
                </span>
              </label>
            </div>

            <button
              type="button"
              disabled={!isOnline || analyzing || ocrRunning || extractedText.trim().length < 15}
              onClick={() => {
                void handleGenerateSummary();
              }}
              className="w-full min-h-[48px] px-5 rounded-full bg-[#5B3DF5] hover:bg-[#4F32E0] text-white text-sm font-bold shadow-md shadow-[#5B3DF5]/25 active:scale-[0.99] transition inline-flex items-center justify-center gap-2 disabled:opacity-40"
            >
              {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{analyzing ? t.aiSummary.analyzing : t.aiSummary.generateBtn}</span>
            </button>
          </section>
          )}

          {/* Right Column: Elevated AI Summary Card + Action Pills */}
          <section className={`${file || pasteMode ? 'lg:col-span-7' : 'lg:col-span-12 max-w-3xl mx-auto w-full'} space-y-4`}>
            {!report && !analyzing && (
              <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-8 text-center space-y-3 shadow-lavender">
                <div className="w-12 h-12 rounded-2xl bg-[#EFEAFF] dark:bg-[#28204F] text-[#5B3DF5] dark:text-[#A78BFA] flex items-center justify-center mx-auto">
                  <Sparkles className="w-6 h-6" />
                </div>
                <h2 className="text-base font-bold text-[#17132B] dark:text-white">{t.aiSummary.summaryHeading}</h2>
                <p className="text-sm text-[#6B638C] dark:text-[#A69DC9] max-w-md mx-auto leading-relaxed">
                  {t.aiSummary.subtitle}
                </p>
              </div>
            )}

            {analyzing && (
              <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-10 text-center space-y-3 shadow-lavender">
                <div className="w-12 h-12 rounded-full bg-[#EFEAFF] dark:bg-[#28204F] flex items-center justify-center mx-auto">
                  <Loader2 className="w-6 h-6 text-[#5B3DF5] dark:text-[#A78BFA] animate-spin" />
                </div>
                <p className="text-base font-bold text-[#17132B] dark:text-white">{t.aiSummary.analyzing}</p>
              </div>
            )}

            {report && !analyzing && (
              <>
                {/* Main Elevated Summary Card */}
                <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-5 sm:p-6 shadow-lavender space-y-5">
                  {reportLang !== language && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F8F6FF] dark:bg-[#241E46] border border-[#E6E0FA] dark:border-[#352C63] px-3 py-2 text-xs">
                      <span className="text-[#4C4370] dark:text-[#DDD6FE] font-medium">
                        {language === 'hi'
                          ? 'यह सारांश अभी अंग्रेज़ी में है।'
                          : 'This summary is currently in Hindi.'}
                      </span>
                      <button
                        type="button"
                        disabled={!isOnline && !reportsCacheRef.current[language]}
                        onClick={() => {
                          void handleGenerateSummary(language);
                        }}
                        className="px-3 py-1 rounded-full bg-[#5B3DF5] text-white font-bold inline-flex items-center gap-1.5 disabled:opacity-40"
                      >
                        <Languages className="w-3.5 h-3.5" />
                        <span>{language === 'hi' ? 'हिन्दी में दिखाएँ' : 'Show in English'}</span>
                      </button>
                    </div>
                  )}

                  {/* Purple Sparkle Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5B3DF5] dark:text-[#A78BFA]">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{report.documentType}</span>
                      </div>
                      <h2 className="text-xl font-extrabold text-[#17132B] dark:text-white leading-snug">
                        {report.title}
                      </h2>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        void handleCopySummary();
                      }}
                      aria-label={copiedSummary ? t.copied : t.copyText}
                      className="min-h-[38px] px-3 rounded-full bg-[#F8F6FF] dark:bg-[#241E46] border border-[#E6E0FA] dark:border-[#352C63] text-xs font-bold text-[#5B3DF5] dark:text-[#DDD6FE] inline-flex items-center gap-1.5 shrink-0 hover:bg-[#EFEAFF] transition"
                    >
                      {copiedSummary ? <Check className="w-3.5 h-3.5 text-[#10B981]" /> : <Copy className="w-3.5 h-3.5" />}
                      <span className="hidden sm:inline">{copiedSummary ? t.copied : t.copyText}</span>
                    </button>
                  </div>

                  {/* Executive Summary */}
                  <div className="space-y-1.5">
                    <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#5B3DF5] dark:text-[#A78BFA]">
                      {language === 'hi' ? 'मुख्य सारांश' : 'Executive Summary'}
                    </h3>
                    <p className="text-sm sm:text-[15px] text-[#2E274A] dark:text-[#E5E0FF] leading-relaxed">
                      {report.summary}
                    </p>
                  </div>

                  {/* Key Takeaways */}
                  {report.keyPoints.length > 0 && (
                    <div className="pt-4 border-t border-[#F3F0FF] dark:border-[#29224E] space-y-2.5">
                      <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#5B3DF5] dark:text-[#A78BFA]">
                        {language === 'hi' ? 'मुख्य बिंदु' : 'Key Takeaways'}
                      </h3>
                      <ul className="space-y-2">
                        {report.keyPoints.map((point, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2.5 text-sm text-[#2E274A] dark:text-[#DDD6FE] leading-relaxed"
                          >
                            <span className="mt-2 w-2 h-2 rounded-full bg-[#5B3DF5] dark:bg-[#A78BFA] shrink-0" />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Important Dates & Facts */}
                  <div className="pt-4 border-t border-[#F3F0FF] dark:border-[#29224E] space-y-3">
                    <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#5B3DF5] dark:text-[#A78BFA]">
                      {language === 'hi' ? 'महत्वपूर्ण तिथियाँ और तथ्य' : 'Important Dates & Facts'}
                    </h3>
                    {report.importantInfo.length === 0 ? (
                      <p className="text-sm text-[#6B638C] dark:text-[#A69DC9]">{t.aiSummary.emptyFacts}</p>
                    ) : (
                      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {report.importantInfo.map((info, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl bg-[#F8F6FF] dark:bg-[#120E24] border border-[#EAE4FF] dark:border-[#2B244E] p-3"
                          >
                            <dt className="text-[11px] font-semibold text-[#6B638C] dark:text-[#A69DC9]">
                              {info.label}
                            </dt>
                            <dd className="mt-0.5 text-sm font-bold text-[#17132B] dark:text-white break-words">
                              {info.value}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>

                  {/* Keywords / Recommendations */}
                  {report.keywords.length > 0 && (
                    <div className="pt-4 border-t border-[#F3F0FF] dark:border-[#29224E] space-y-2.5">
                      <div className="flex items-center gap-1.5">
                        <Tag className="w-3.5 h-3.5 text-[#5B3DF5] dark:text-[#A78BFA]" />
                        <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#5B3DF5] dark:text-[#A78BFA]">
                          {language === 'hi' ? 'कीवर्ड और सुझाव' : 'Keywords & Recommendations'}
                        </h3>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {report.keywords.map((kw, idx) => (
                          <span
                            key={idx}
                            className="px-3 py-1 rounded-full bg-[#EFEAFF] dark:bg-[#28204F] text-[#5B3DF5] dark:text-[#DDD6FE] text-xs font-semibold"
                          >
                            {kw}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Full-Width Royal Purple Primary CTA */}
                  <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
                    {file && (
                      <button
                        type="button"
                        onClick={() => {
                          void openFullPdfViewer();
                        }}
                        className="flex-1 min-h-[48px] px-5 rounded-full bg-[#5B3DF5] hover:bg-[#4F32E0] text-white text-sm font-bold shadow-md shadow-[#5B3DF5]/25 active:scale-[0.98] transition inline-flex items-center justify-center gap-2 whitespace-nowrap"
                      >
                        <Eye className="w-4 h-4 shrink-0" />
                        <span>{language === 'hi' ? 'पूरा PDF देखें' : 'View Full PDF'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        void handleDownloadReport();
                      }}
                      className={`${file ? '' : 'flex-1'} min-h-[48px] px-5 rounded-full bg-[#EFEAFF] dark:bg-[#28204F] hover:bg-[#E4DCFF] dark:hover:bg-[#322866] text-[#5B3DF5] dark:text-[#DDD6FE] text-sm font-bold active:scale-[0.98] transition inline-flex items-center justify-center gap-2 whitespace-nowrap`}
                    >
                      <Download className="w-4 h-4 shrink-0" />
                      <span>{language === 'hi' ? 'रिपोर्ट PDF' : 'Report PDF'}</span>
                    </button>
                  </div>
                </div>

                {/* Horizontal Action Pills Below Card */}
                <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
                  <button
                    type="button"
                    onClick={handleWhatsAppShare}
                    className="min-h-[42px] px-4 rounded-full bg-[#ECFDF5] dark:bg-[#0B2E24] border border-[#A7F3D0] dark:border-emerald-900/60 shadow-lavender text-[#059669] dark:text-[#34D399] text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 hover:bg-[#D1FAE5] dark:hover:bg-[#0F3D30] transition"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>{language === 'hi' ? 'WhatsApp शेयर' : 'WhatsApp'}</span>
                  </button>

                  {isSpeechSynthesisSupported() && (
                    <button
                      type="button"
                      onClick={handleToggleSpeak}
                      className={`min-h-[42px] px-4 rounded-full border shadow-lavender text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition ${
                        isSpeaking
                          ? 'bg-[#5B3DF5] text-white border-[#5B3DF5]'
                          : 'bg-white dark:bg-[#1B1636] border-[#E6E0FA] dark:border-[#2C2552] text-[#17132B] dark:text-white hover:bg-[#EFEAFF] dark:hover:bg-[#27204B]'
                      }`}
                    >
                      {isSpeaking ? (
                        <>
                          <Square className="w-3.5 h-3.5 fill-current" />
                          <span>{language === 'hi' ? 'रोकें' : 'Stop'}</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-4 h-4 text-[#5B3DF5] dark:text-[#A78BFA]" />
                          <span>{language === 'hi' ? 'सुनें' : 'Listen'}</span>
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleOpenCalendarModal}
                    className="min-h-[42px] px-4 rounded-full bg-white dark:bg-[#1B1636] border border-[#E6E0FA] dark:border-[#2C2552] shadow-lavender text-[#17132B] dark:text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 hover:bg-[#EFEAFF] dark:hover:bg-[#27204B] transition"
                  >
                    <CalendarPlus className="w-4 h-4 text-[#5B3DF5] dark:text-[#A78BFA]" />
                    <span>{language === 'hi' ? 'कैलेंडर रिमाइंडर' : 'Add to Calendar'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      void handleSharePdf();
                    }}
                    className="min-h-[42px] px-4 rounded-full bg-white dark:bg-[#1B1636] border border-[#E6E0FA] dark:border-[#2C2552] shadow-lavender text-[#17132B] dark:text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 hover:bg-[#EFEAFF] dark:hover:bg-[#27204B] transition"
                  >
                    <Share2 className="w-4 h-4 text-[#5B3DF5] dark:text-[#A78BFA]" />
                    <span>{language === 'hi' ? 'PDF शेयर करें' : 'Share PDF'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowFolderModal(true)}
                    className="min-h-[42px] px-4 rounded-full bg-white dark:bg-[#1B1636] border border-[#E6E0FA] dark:border-[#2C2552] shadow-lavender text-[#17132B] dark:text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 hover:bg-[#EFEAFF] dark:hover:bg-[#27204B] transition"
                  >
                    <BookmarkCheck className="w-4 h-4 text-[#10B981]" />
                    <span>{language === 'hi' ? 'ऑफ़लाइन सहेजें' : 'Save Offline'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={analyzing || !isOnline}
                    onClick={() => {
                      void handleGenerateSummary(reportLang === 'hi' ? 'en' : 'hi');
                    }}
                    className="min-h-[42px] px-4 rounded-full bg-white dark:bg-[#1B1636] border border-[#E6E0FA] dark:border-[#2C2552] shadow-lavender text-[#17132B] dark:text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 hover:bg-[#EFEAFF] dark:hover:bg-[#27204B] transition disabled:opacity-40"
                  >
                    <Languages className="w-4 h-4 text-[#5B3DF5] dark:text-[#A78BFA]" />
                    <span>
                      {reportLang === 'hi'
                        ? language === 'hi'
                          ? 'अंग्रेज़ी में बदलें'
                          : 'Translate to English'
                        : language === 'hi'
                          ? 'हिन्दी में बदलें'
                          : 'Translate to Hindi'}
                    </span>
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* Full PDF Preview Modal */}
      {showFullPdfModal && file && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0E0B1A]/75 backdrop-blur-sm p-3 sm:p-6">
          <div className="w-full max-w-3xl max-h-[90vh] rounded-3xl bg-white dark:bg-[#1B1636] border border-[#EDE8FF] dark:border-[#2C2552] shadow-2xl flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#F3F0FF] dark:border-[#29224E] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#17132B] dark:text-white truncate">{file.name}</p>
                <p className="text-xs text-[#6B638C] dark:text-[#A69DC9] tabular-nums">
                  {t.page} {modalPage} / {pageCount} · {formatBytes(file.size)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => downloadBlob(file, file.name)}
                  className="min-h-[38px] px-3.5 rounded-full bg-[#5B3DF5] text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t.download}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowFullPdfModal(false)}
                  aria-label={t.close}
                  className="min-h-[38px] min-w-[38px] rounded-full bg-[#F8F6FF] dark:bg-[#241E46] text-[#4C4370] dark:text-[#DDD6FE] flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-[#F8F6FF] dark:bg-[#120E24] p-4 flex items-center justify-center">
              {modalLoading ? (
                <Loader2 className="w-7 h-7 text-[#5B3DF5] animate-spin" />
              ) : (
                modalPageUrl && (
                  <img
                    src={modalPageUrl}
                    alt={`${file.name} page ${modalPage}`}
                    className="max-w-full max-h-[70vh] object-contain rounded-xl shadow-lavender-lg bg-white"
                  />
                )
              )}
            </div>

            {pageCount > 1 && (
              <div className="px-5 py-3 border-t border-[#F3F0FF] dark:border-[#29224E] flex items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={modalPage <= 1 || modalLoading}
                  onClick={() => {
                    void changeModalPage(modalPage - 1);
                  }}
                  className="min-h-[40px] px-4 rounded-full bg-[#EFEAFF] dark:bg-[#28204F] text-[#5B3DF5] dark:text-[#DDD6FE] text-xs font-bold inline-flex items-center gap-1 disabled:opacity-35"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>{language === 'hi' ? 'पिछला' : 'Prev'}</span>
                </button>
                <span className="text-sm font-bold text-[#17132B] dark:text-white tabular-nums">
                  {modalPage} / {pageCount}
                </span>
                <button
                  type="button"
                  disabled={modalPage >= pageCount || modalLoading}
                  onClick={() => {
                    void changeModalPage(modalPage + 1);
                  }}
                  className="min-h-[40px] px-4 rounded-full bg-[#EFEAFF] dark:bg-[#28204F] text-[#5B3DF5] dark:text-[#DDD6FE] text-xs font-bold inline-flex items-center gap-1 disabled:opacity-35"
                >
                  <span>{language === 'hi' ? 'अगला' : 'Next'}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Save Offline / Save to Folder Modal */}
      {showFolderModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0E0B1A]/65 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#1B1636] border border-[#EDE8FF] dark:border-[#2C2552] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-extrabold text-[#17132B] dark:text-white">
                {t.aiSummary.chooseFolderTitle}
              </h3>
              <button
                type="button"
                onClick={() => setShowFolderModal(false)}
                aria-label={t.close}
                className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-[#6B638C] hover:bg-[#EFEAFF] dark:hover:bg-[#27204B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {folders.map((folder) => {
                const active = selectedFolder === folder;
                return (
                  <button
                    key={folder}
                    type="button"
                    onClick={() => setSelectedFolder(folder)}
                    className={`min-h-[44px] px-3.5 rounded-2xl text-sm font-bold border text-left truncate transition ${
                      active
                        ? 'bg-[#5B3DF5] text-white border-[#5B3DF5] shadow-sm shadow-[#5B3DF5]/25'
                        : 'border-[#E6E0FA] dark:border-[#352C63] text-[#4C4370] dark:text-[#DDD6FE] hover:bg-[#F8F6FF] dark:hover:bg-[#241E46]'
                    }`}
                  >
                    {folder}
                  </button>
                );
              })}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder={t.aiSummary.newFolderPlaceholder}
                className="flex-1 min-h-[44px] px-3.5 rounded-2xl border border-[#E6E0FA] dark:border-[#352C63] bg-[#F8F6FF] dark:bg-[#120E24] text-sm text-[#17132B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#5B3DF5]/30"
              />
              <button
                type="button"
                onClick={handleCreateFolder}
                className="min-h-[44px] px-4 rounded-2xl bg-[#EFEAFF] dark:bg-[#28204F] text-[#5B3DF5] dark:text-[#DDD6FE] text-xs font-bold whitespace-nowrap"
              >
                {t.aiSummary.createFolder}
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                void handleSaveToFolder();
              }}
              className="w-full min-h-[48px] rounded-full bg-[#5B3DF5] hover:bg-[#4F32E0] text-white text-sm font-bold shadow-md shadow-[#5B3DF5]/25 transition"
            >
              {t.aiSummary.saveToFolder} ({selectedFolder})
            </button>
          </div>
        </div>
      )}

      {/* Add to Calendar (.ics) Modal */}
      {showCalendarModal && report && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0E0B1A]/60 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#1B1636] border border-[#EDE8FF] dark:border-[#2C2552] p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-[#17132B] dark:text-white inline-flex items-center gap-2">
                <CalendarPlus className="w-5 h-5 text-[#5B3DF5] dark:text-[#A78BFA]" />
                <span>{language === 'hi' ? 'कैलेंडर रिमाइंडर जोड़ें' : 'Add Calendar Reminder'}</span>
              </h2>
              <button
                type="button"
                onClick={() => setShowCalendarModal(false)}
                aria-label={t.close}
                className="min-h-[40px] min-w-[40px] rounded-full hover:bg-[#EFEAFF] dark:hover:bg-[#241E46] flex items-center justify-center text-[#6B638C]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {extractEventCandidates(report).length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold text-[#6B638C] dark:text-[#A69DC9]">
                  {language === 'hi' ? 'दस्तावेज़ से मिली तारीखें:' : 'Dates found in document:'}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {extractEventCandidates(report).map((c) => (
                    <button
                      key={c.dateIso}
                      type="button"
                      onClick={() => {
                        setEventDate(c.dateIso);
                        setEventTitle(`${report.documentType}: ${c.label}`.slice(0, 100));
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                        eventDate === c.dateIso
                          ? 'bg-[#5B3DF5] text-white border-[#5B3DF5]'
                          : 'bg-[#F8F6FF] dark:bg-[#120E24] text-[#4C4370] dark:text-[#DDD6FE] border-[#E6E0FA] dark:border-[#352C63]'
                      }`}
                    >
                      {c.label} · {c.dateIso}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-[#544B7A] dark:text-[#C4B5FD]">
                  {language === 'hi' ? 'इवेंट का नाम' : 'Event Title'}
                </label>
                <input
                  type="text"
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-2xl border border-[#E6E0FA] dark:border-[#352C63] bg-[#F8F6FF] dark:bg-[#120E24] text-sm text-[#17132B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#5B3DF5]/30"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#544B7A] dark:text-[#C4B5FD]">
                  {language === 'hi' ? 'तारीख' : 'Date'}
                </label>
                <input
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-2xl border border-[#E6E0FA] dark:border-[#352C63] bg-[#F8F6FF] dark:bg-[#120E24] text-sm text-[#17132B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#5B3DF5]/30"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#544B7A] dark:text-[#C4B5FD]">
                  {language === 'hi' ? 'विवरण (वैकल्पिक)' : 'Notes (optional)'}
                </label>
                <textarea
                  rows={2}
                  value={eventDesc}
                  onChange={(e) => setEventDesc(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E0FA] dark:border-[#352C63] bg-[#F8F6FF] dark:bg-[#120E24] text-xs text-[#17132B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#5B3DF5]/30"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={!eventDate}
              onClick={handleExportIcs}
              className="w-full min-h-[48px] rounded-full bg-[#5B3DF5] hover:bg-[#4F32E0] text-white text-sm font-bold shadow-md shadow-[#5B3DF5]/25 disabled:opacity-40 transition"
            >
              {language === 'hi' ? 'कैलेंडर फ़ाइल (.ics) डाउनलोड करें' : 'Download Calendar File (.ics)'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
