import React, {createContext, useCallback, useContext, useEffect, useState} from 'react';
import {TRANSLATIONS, TranslationDictionary} from '../i18n/translations';
import {
  addSavedFolder,
  clearAllRecentFiles,
  deleteRecentFile,
  getSavedFolders,
  getStoredLanguage,
  getStoredTheme,
  hasCompletedOnboarding,
  listRecentFiles,
  moveRecentFileToFolder as moveRecentFileInDb,
  renameRecentFile as renameRecentFileInDb,
  sanitizeFileName,
  saveRecentFile,
  setOnboardingCompleted,
  setStoredLanguage,
  setStoredTheme,
} from '../lib/storage';
import {AiWorkspaceMode, Language, MainTab, RecentFileRecord, ThemeMode, ToolId} from '../types';

interface AppContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: TranslationDictionary;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  resolvedDark: boolean;
  recentFiles: RecentFileRecord[];
  addRecentFile: (record: Omit<RecentFileRecord, 'id' | 'createdAt'>) => Promise<RecentFileRecord>;
  renameRecentFile: (id: string, newName: string) => Promise<void>;
  moveRecentFileToFolder: (id: string, folder?: string) => Promise<void>;
  removeRecentFile: (id: string) => Promise<void>;
  clearRecentFiles: () => Promise<void>;
  activeTool: ToolId | null;
  openTool: (toolId: ToolId) => void;
  closeTool: () => void;
  activeTab: MainTab;
  setActiveTab: (tab: MainTab) => void;
  aiMode: AiWorkspaceMode;
  setAiMode: (mode: AiWorkspaceMode) => void;
  showOnboarding: boolean;
  completeOnboarding: () => void;
  replayOnboarding: () => void;
  folders: string[];
  createFolder: (name: string) => void;
  pendingAiFile: File | null;
  openAiSummaryWithFile: (file: File) => void;
  clearPendingAiFile: () => void;
  pendingAiChatFile: File | null;
  openAiChatWithFile: (file?: File) => void;
  clearPendingAiChatFile: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [language, setLangState] = useState<Language>(() => getStoredLanguage());
  const [theme, setThemeState] = useState<ThemeMode>(() => getStoredTheme());
  const [resolvedDark, setResolvedDark] = useState(false);
  const [recentFiles, setRecentFiles] = useState<RecentFileRecord[]>([]);
  const [activeTool, setActiveTool] = useState<ToolId | null>(null);
  const [activeTab, setActiveTabState] = useState<MainTab>('home');
  const [aiMode, setAiModeState] = useState<AiWorkspaceMode>('summary');
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => !hasCompletedOnboarding());
  const [folders, setFolders] = useState<string[]>(() => getSavedFolders());
  const [pendingAiFile, setPendingAiFile] = useState<File | null>(null);
  const [pendingAiChatFile, setPendingAiChatFile] = useState<File | null>(null);

  const setLanguage = useCallback((lang: Language) => {
    setLangState(lang);
    setStoredLanguage(lang);
    document.documentElement.lang = lang;
  }, []);

  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode);
    setStoredTheme(mode);
  }, []);

  const setActiveTab = useCallback((tab: MainTab) => {
    setActiveTool(null);
    setActiveTabState(tab);
    window.scrollTo({top: 0, behavior: 'instant' as ScrollBehavior});
  }, []);

  const setAiMode = useCallback((mode: AiWorkspaceMode) => {
    setAiModeState(mode);
    window.scrollTo({top: 0, behavior: 'instant' as ScrollBehavior});
  }, []);

  const completeOnboarding = useCallback(() => {
    setOnboardingCompleted(true);
    setShowOnboarding(false);
    window.scrollTo({top: 0, behavior: 'instant' as ScrollBehavior});
  }, []);

  const replayOnboarding = useCallback(() => {
    setShowOnboarding(true);
    window.scrollTo({top: 0, behavior: 'instant' as ScrollBehavior});
  }, []);

  const createFolder = useCallback((name: string) => {
    setFolders(addSavedFolder(name));
  }, []);

  const openAiSummaryWithFile = useCallback((file: File) => {
    setPendingAiFile(file);
    setAiModeState('summary');
    setActiveTool(null);
    setActiveTabState('ai-summary');
    window.scrollTo({top: 0, behavior: 'instant' as ScrollBehavior});
  }, []);

  const clearPendingAiFile = useCallback(() => {
    setPendingAiFile(null);
  }, []);

  const openAiChatWithFile = useCallback((file?: File) => {
    if (file) {
      setPendingAiChatFile(file);
    }
    setAiModeState('chat');
    setActiveTool(null);
    setActiveTabState('ai-summary');
    window.scrollTo({top: 0, behavior: 'instant' as ScrollBehavior});
  }, []);

  const clearPendingAiChatFile = useCallback(() => {
    setPendingAiChatFile(null);
  }, []);

  // Apply light/dark theme class to <html> cleanly
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches);
      setResolvedDark(dark);
      document.documentElement.classList.toggle('dark', dark);
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        themeMeta.setAttribute('content', dark ? '#0E0B1A' : '#5B3DF5');
      }
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    listRecentFiles().then(setRecentFiles).catch(() => {});
  }, []);

  // Support Android PWA launcher shortcuts (/?shortcut=<toolId> or /#tool/<toolId>)
  useEffect(() => {
    const validTools: ToolId[] = [
      'image-to-pdf',
      'pdf-to-images',
      'merge-pdf',
      'split-pdf',
      'compress-pdf',
      'document-scanner',
      'ocr',
      'organize-pdf',
      'annotate-pdf',
      'watermark',
      'signature',
      'protect-pdf',
      'unlock-pdf',
      'passport-photo',
    ];
    const params = new URLSearchParams(window.location.search);
    const shortcutParam = params.get('shortcut');
    const hashMatch = window.location.hash.match(/^#tool\/([a-z0-9-]+)$/);
    const candidate = (shortcutParam || hashMatch?.[1] || '') as ToolId;
    if (validTools.includes(candidate)) {
      setOnboardingCompleted(true);
      setShowOnboarding(false);
      setActiveTool(candidate);
      if (shortcutParam) {
        params.delete('shortcut');
        const nextQuery = params.toString();
        const cleanUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}#tool/${candidate}`;
        window.history.replaceState({toolId: candidate}, '', cleanUrl);
      }
    }
  }, []);

  // Consume files shared from Android share sheet via sw-share-target.js (local IndexedDB only)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('shared') !== '1' || typeof indexedDB === 'undefined') {
      return;
    }

    let cancelled = false;
    const consumeSharedInbox = async () => {
      try {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const req = indexedDB.open('pdfsmart_shared_inbox', 1);
          req.onupgradeneeded = () => {
            const database = req.result;
            if (!database.objectStoreNames.contains('incoming')) {
              database.createObjectStore('incoming', {keyPath: 'id', autoIncrement: true});
            }
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });

        const records = await new Promise<
          Array<{id: number; name: string; type: string; size: number; blob: Blob}>
        >((resolve, reject) => {
          const tx = db.transaction('incoming', 'readonly');
          const req = tx.objectStore('incoming').getAll();
          req.onsuccess = () => resolve((req.result as Array<{id: number; name: string; type: string; size: number; blob: Blob}>) || []);
          req.onerror = () => reject(req.error);
        });

        if (records.length > 0 && !cancelled) {
          // Clear temporary inbox immediately after reading
          await new Promise<void>((resolve, reject) => {
            const tx = db.transaction('incoming', 'readwrite');
            tx.objectStore('incoming').clear();
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
          });

          setOnboardingCompleted(true);
          setShowOnboarding(false);

          for (const rec of records) {
            const mime = rec.type || rec.blob.type || 'application/pdf';
            const saved = await saveRecentFile({
              name: rec.name || 'shared-document.pdf',
              toolId: mime.startsWith('image/') ? 'image-to-pdf' : 'merge-pdf',
              mimeType: mime,
              size: rec.size || rec.blob.size,
              blob: rec.blob,
            });
            setRecentFiles((prev) => [saved, ...prev].slice(0, 20));
          }
          setActiveTool(null);
          setActiveTabState('files');
        }
        db.close();
      } catch {
        // Ignore unavailable inbox storage
      } finally {
        params.delete('shared');
        const nextQuery = params.toString();
        const cleanUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
        window.history.replaceState(null, '', cleanUrl);
      }
    };

    void consumeSharedInbox();
    return () => {
      cancelled = true;
    };
  }, []);

  // Android / browser hardware back button support for active tools
  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      const tool = (event.state as {toolId?: ToolId | null} | null)?.toolId ?? null;
      setActiveTool(tool);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openTool = useCallback((toolId: ToolId) => {
    setActiveTool(toolId);
    window.history.pushState({toolId}, '', `#tool/${toolId}`);
    window.scrollTo({top: 0, behavior: 'instant' as ScrollBehavior});
  }, []);

  const closeTool = useCallback(() => {
    setActiveTool(null);
    if (window.location.hash.startsWith('#tool/')) {
      window.history.back();
    }
  }, []);

  const addRecentFile = useCallback(async (record: Omit<RecentFileRecord, 'id' | 'createdAt'>) => {
    const saved = await saveRecentFile(record);
    setRecentFiles((prev) => [saved, ...prev].slice(0, 20));
    return saved;
  }, []);

  const renameRecentFile = useCallback(async (id: string, newName: string) => {
    const updated = await renameRecentFileInDb(id, newName);
    setRecentFiles((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        if (updated) return {...item, name: updated.name};
        return {...item, name: sanitizeFileName(newName, item.name)};
      }),
    );
  }, []);

  const moveRecentFileToFolder = useCallback(async (id: string, folder?: string) => {
    const cleanedFolder = folder?.trim().slice(0, 40) || undefined;
    await moveRecentFileInDb(id, cleanedFolder);
    setRecentFiles((prev) =>
      prev.map((item) => (item.id === id ? {...item, folder: cleanedFolder} : item)),
    );
  }, []);

  const removeRecentFile = useCallback(async (id: string) => {
    await deleteRecentFile(id);
    setRecentFiles((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearRecentFiles = useCallback(async () => {
    await clearAllRecentFiles();
    setRecentFiles([]);
  }, []);

  return (
    <AppContext.Provider
      value={{
        language,
        setLanguage,
        t: TRANSLATIONS[language],
        theme,
        setTheme,
        resolvedDark,
        recentFiles,
        addRecentFile,
        renameRecentFile,
        moveRecentFileToFolder,
        removeRecentFile,
        clearRecentFiles,
        activeTool,
        openTool,
        closeTool,
        activeTab,
        setActiveTab,
        aiMode,
        setAiMode,
        showOnboarding,
        completeOnboarding,
        replayOnboarding,
        folders,
        createFolder,
        pendingAiFile,
        openAiSummaryWithFile,
        clearPendingAiFile,
        pendingAiChatFile,
        openAiChatWithFile,
        clearPendingAiChatFile,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
