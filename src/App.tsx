import {AlertTriangle, Loader2, X} from 'lucide-react';
import React, {Suspense, lazy, useEffect, useState} from 'react';
import {BottomNav, TopBar} from './components/layout/Navigation';
import {OfflineIndicator} from './components/layout/PWAInstallButton';
import {HomeScreen} from './components/screens/HomeScreen';
import {OnboardingScreen} from './components/screens/OnboardingScreen';
import {AppProvider, useApp} from './context/AppContext';
import {ToolId} from './types';

// Lazy-load secondary screens and all 14 PDF tools so the initial mobile bundle stays lean.
// Workbox still precaches every split chunk in the background for offline use.
const AiSummaryScreen = lazy(() =>
  import('./components/screens/AiSummaryScreen').then((m) => ({default: m.AiSummaryScreen})),
);
const AiChatScreen = lazy(() => import('./components/screens/AiChatScreen').then((m) => ({default: m.AiChatScreen})));
const FilesScreen = lazy(() => import('./components/screens/FilesScreen').then((m) => ({default: m.FilesScreen})));
const SettingsScreen = lazy(() =>
  import('./components/screens/SettingsScreen').then((m) => ({default: m.SettingsScreen})),
);

const ImageToPdfTool = lazy(() =>
  import('./components/tools/ImageToPdfTool').then((m) => ({default: m.ImageToPdfTool})),
);
const PdfToImagesTool = lazy(() =>
  import('./components/tools/PdfToImagesTool').then((m) => ({default: m.PdfToImagesTool})),
);
const MergePdfTool = lazy(() => import('./components/tools/MergePdfTool').then((m) => ({default: m.MergePdfTool})));
const SplitPdfTool = lazy(() => import('./components/tools/SplitPdfTool').then((m) => ({default: m.SplitPdfTool})));
const CompressPdfTool = lazy(() =>
  import('./components/tools/CompressPdfTool').then((m) => ({default: m.CompressPdfTool})),
);
const DocumentScannerTool = lazy(() =>
  import('./components/tools/DocumentScannerTool').then((m) => ({default: m.DocumentScannerTool})),
);
const OcrTool = lazy(() => import('./components/tools/OcrTool').then((m) => ({default: m.OcrTool})));
const OrganizePdfTool = lazy(() =>
  import('./components/tools/OrganizePdfTool').then((m) => ({default: m.OrganizePdfTool})),
);
const AnnotatePdfTool = lazy(() =>
  import('./components/tools/AnnotatePdfTool').then((m) => ({default: m.AnnotatePdfTool})),
);
const WatermarkTool = lazy(() => import('./components/tools/WatermarkTool').then((m) => ({default: m.WatermarkTool})));
const SignatureTool = lazy(() => import('./components/tools/SignatureTool').then((m) => ({default: m.SignatureTool})));
const ProtectPdfTool = lazy(() =>
  import('./components/tools/ProtectPdfTool').then((m) => ({default: m.ProtectPdfTool})),
);
const UnlockPdfTool = lazy(() => import('./components/tools/UnlockPdfTool').then((m) => ({default: m.UnlockPdfTool})));
const PassportPhotoTool = lazy(() =>
  import('./components/tools/PassportPhotoTool').then((m) => ({default: m.PassportPhotoTool})),
);
const IdCardTool = lazy(() => import('./components/tools/IdCardTool').then((m) => ({default: m.IdCardTool})));
const RedactPdfTool = lazy(() =>
  import('./components/tools/RedactPdfTool').then((m) => ({default: m.RedactPdfTool})),
);

const ChunkFallback: React.FC<{label: string}> = ({label}) => (
  <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 flex flex-col items-center justify-center gap-3 text-center">
    <div className="w-12 h-12 rounded-2xl bg-[#EFEAFF] dark:bg-[#28204F] text-[#5B3DF5] dark:text-[#A78BFA] flex items-center justify-center">
      <Loader2 className="w-6 h-6 animate-spin" />
    </div>
    <p className="text-sm font-semibold text-[#544B7A] dark:text-[#C4B5FD]">{label}</p>
  </div>
);

const ToolRenderer: React.FC<{toolId: ToolId}> = ({toolId}) => {
  switch (toolId) {
    case 'image-to-pdf':
      return <ImageToPdfTool />;
    case 'pdf-to-images':
      return <PdfToImagesTool />;
    case 'merge-pdf':
      return <MergePdfTool />;
    case 'split-pdf':
      return <SplitPdfTool />;
    case 'compress-pdf':
      return <CompressPdfTool />;
    case 'document-scanner':
      return <DocumentScannerTool />;
    case 'ocr':
      return <OcrTool />;
    case 'organize-pdf':
      return <OrganizePdfTool />;
    case 'annotate-pdf':
      return <AnnotatePdfTool />;
    case 'watermark':
      return <WatermarkTool />;
    case 'signature':
      return <SignatureTool />;
    case 'protect-pdf':
      return <ProtectPdfTool />;
    case 'unlock-pdf':
      return <UnlockPdfTool />;
    case 'passport-photo':
      return <PassportPhotoTool />;
    case 'id-card':
      return <IdCardTool />;
    case 'redact-pdf':
      return <RedactPdfTool />;
  }
};

const AppShell: React.FC = () => {
  const {activeTool, activeTab, setActiveTab, aiMode, showOnboarding, sharedNotice, clearSharedNotice, language, t} =
    useApp();

  // Mount AI Summary / AI Chat chunks on first visit to each mode, then keep mounted while on the AI tab
  // so switching Summary <-> Chat preserves uploaded PDFs and chat history without eager loading both.
  const [visitedAiSummary, setVisitedAiSummary] = useState(false);
  const [visitedAiChat, setVisitedAiChat] = useState(false);

  useEffect(() => {
    if (activeTab === 'ai-summary') {
      if (aiMode === 'summary' && !visitedAiSummary) {
        setVisitedAiSummary(true);
      } else if (aiMode === 'chat' && !visitedAiChat) {
        setVisitedAiChat(true);
      }
    }
  }, [activeTab, aiMode, visitedAiSummary, visitedAiChat]);

  const loadingLabel = language === 'hi' ? 'लोड हो रहा है...' : 'Loading...';

  if (showOnboarding) {
    return <OnboardingScreen />;
  }

  return (
    <div className="min-h-screen w-full overflow-x-clip flex flex-col bg-gradient-to-b from-[#F8F6FF] via-white to-[#F8F6FF] dark:from-[#0E0B1A] dark:via-[#141026] dark:to-[#0E0B1A] text-[#17132B] dark:text-[#F5F3FF]">
      <TopBar activeTab={activeTab} onSelectTab={setActiveTab} />

      {sharedNotice && (
        <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 pt-3">
          <div
            role="alert"
            className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 flex items-start justify-between gap-3 text-xs sm:text-sm text-amber-950 dark:text-amber-200"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>{sharedNotice.text}</span>
            </div>
            <button
              type="button"
              onClick={clearSharedNotice}
              aria-label={t.close}
              className="p-1 rounded-full hover:bg-amber-100 dark:hover:bg-amber-900/40 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 w-full min-w-0">
        {activeTool ? (
          <Suspense fallback={<ChunkFallback label={loadingLabel} />}>
            <ToolRenderer toolId={activeTool} />
          </Suspense>
        ) : activeTab === 'home' ? (
          <HomeScreen mode="home" onSwitchTab={setActiveTab} />
        ) : activeTab === 'tools' ? (
          <HomeScreen mode="tools" onSwitchTab={setActiveTab} />
        ) : activeTab === 'ai-summary' ? (
          <Suspense fallback={<ChunkFallback label={loadingLabel} />}>
            {(visitedAiSummary || aiMode === 'summary') && (
              <div className={aiMode === 'summary' ? 'block' : 'hidden'}>
                <AiSummaryScreen />
              </div>
            )}
            {(visitedAiChat || aiMode === 'chat') && (
              <div className={aiMode === 'chat' ? 'block' : 'hidden'}>
                <AiChatScreen />
              </div>
            )}
          </Suspense>
        ) : activeTab === 'files' ? (
          <Suspense fallback={<ChunkFallback label={loadingLabel} />}>
            <FilesScreen />
          </Suspense>
        ) : (
          <Suspense fallback={<ChunkFallback label={loadingLabel} />}>
            <SettingsScreen />
          </Suspense>
        )}
      </main>

      <BottomNav activeTab={activeTab} onSelectTab={setActiveTab} />
      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
