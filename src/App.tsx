import {AlertTriangle, X} from 'lucide-react';
import React from 'react';
import {BottomNav, TopBar} from './components/layout/Navigation';
import {OfflineIndicator} from './components/layout/PWAInstallButton';
import {AiChatScreen} from './components/screens/AiChatScreen';
import {AiSummaryScreen} from './components/screens/AiSummaryScreen';
import {FilesScreen} from './components/screens/FilesScreen';
import {HomeScreen} from './components/screens/HomeScreen';
import {OnboardingScreen} from './components/screens/OnboardingScreen';
import {SettingsScreen} from './components/screens/SettingsScreen';
import {AnnotatePdfTool} from './components/tools/AnnotatePdfTool';
import {CompressPdfTool} from './components/tools/CompressPdfTool';
import {DocumentScannerTool} from './components/tools/DocumentScannerTool';
import {ImageToPdfTool} from './components/tools/ImageToPdfTool';
import {MergePdfTool} from './components/tools/MergePdfTool';
import {OcrTool} from './components/tools/OcrTool';
import {OrganizePdfTool} from './components/tools/OrganizePdfTool';
import {PassportPhotoTool} from './components/tools/PassportPhotoTool';
import {PdfToImagesTool} from './components/tools/PdfToImagesTool';
import {ProtectPdfTool} from './components/tools/ProtectPdfTool';
import {SignatureTool} from './components/tools/SignatureTool';
import {SplitPdfTool} from './components/tools/SplitPdfTool';
import {UnlockPdfTool} from './components/tools/UnlockPdfTool';
import {WatermarkTool} from './components/tools/WatermarkTool';
import {AppProvider, useApp} from './context/AppContext';
import {ToolId} from './types';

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
  }
};

const AppShell: React.FC = () => {
  const {activeTool, activeTab, setActiveTab, aiMode, showOnboarding, sharedNotice, clearSharedNotice, t} = useApp();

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
          <ToolRenderer toolId={activeTool} />
        ) : activeTab === 'home' ? (
          <HomeScreen mode="home" onSwitchTab={setActiveTab} />
        ) : activeTab === 'tools' ? (
          <HomeScreen mode="tools" onSwitchTab={setActiveTab} />
        ) : activeTab === 'ai-summary' ? (
          <>
            <div className={aiMode === 'summary' ? 'block' : 'hidden'}>
              <AiSummaryScreen />
            </div>
            <div className={aiMode === 'chat' ? 'block' : 'hidden'}>
              <AiChatScreen />
            </div>
          </>
        ) : activeTab === 'files' ? (
          <FilesScreen />
        ) : (
          <SettingsScreen />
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
