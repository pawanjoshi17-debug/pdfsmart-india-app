import React, {useMemo, useState} from 'react';
import {
  ChevronRight,
  Download,
  FileCheck2,
  FileText,
  MessageSquareText,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {TOOL_CATEGORIES, TOOLS} from '../../data/tools';
import {downloadBlob, formatBytes, formatDate, shareOrDownloadBlob} from '../../lib/fileUtils';
import {MainTab, ToolCategory, ToolId} from '../../types';
import {PWAInstallButton} from '../layout/PWAInstallButton';
import {ToolIcon} from '../layout/ToolIcon';

const ORDERED_CATEGORIES: ToolCategory[] = ['convert', 'organize', 'edit', 'scan', 'security'];

const QUICK_TOOL_LABELS: Partial<Record<ToolId, {en: string; hi: string}>> = {
  'document-scanner': {en: 'Scan PDF', hi: 'स्कैन PDF'},
  'image-to-pdf': {en: 'Image to PDF', hi: 'फ़ोटो से PDF'},
  'compress-pdf': {en: 'Compress', hi: 'साइज़ कम करें'},
  'merge-pdf': {en: 'Merge PDF', hi: 'PDF जोड़ें'},
  'split-pdf': {en: 'Split PDF', hi: 'PDF बाँटें'},
  signature: {en: 'Sign PDF', hi: 'साइन PDF'},
};

interface HomeScreenProps {
  mode: 'home' | 'tools';
  onSwitchTab: (tab: MainTab) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({mode, onSwitchTab}) => {
  const {
    t,
    language,
    recentFiles,
    removeRecentFile,
    openTool,
    openAiSummaryWithFile,
    openAiChatWithFile,
    setAiMode,
  } = useApp();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | ToolCategory>('all');

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return t.greetingMorning;
    if (hour < 17) return t.greetingAfternoon;
    return t.greetingEvening;
  }, [t]);

  // Exactly 6 Quick Tools on Home (2 rows of 3)
  const quickTools = useMemo(() => TOOLS.filter((tool) => tool.isQuickAction).slice(0, 6), []);
  const quickIds = useMemo(() => new Set(quickTools.map((q) => q.id)), [quickTools]);

  // On Home default view ('all' and no search), exclude the 6 Quick Tools to prevent duplicates
  const filteredTools = useMemo(() => {
    const q = search.trim().toLowerCase();
    return TOOLS.filter((tool) => {
      if (mode === 'home' && !q && selectedCategory === 'all' && quickIds.has(tool.id)) {
        return false;
      }
      if (selectedCategory !== 'all' && tool.category !== selectedCategory) return false;
      if (!q) return true;
      const copy = t.tools[tool.id];
      const catLabel = t.categories[tool.category].toLowerCase();
      return (
        copy.title.toLowerCase().includes(q) ||
        copy.shortDesc.toLowerCase().includes(q) ||
        tool.id.toLowerCase().includes(q) ||
        catLabel.includes(q)
      );
    });
  }, [mode, search, selectedCategory, quickIds, t]);

  const groupedAllTools = useMemo(() => {
    return ORDERED_CATEGORIES.map((cat) => ({
      category: cat,
      items: TOOLS.filter((tool) => tool.category === cat),
    }));
  }, []);

  const isSearching = search.trim().length > 0;
  const aiMatchesSearch =
    isSearching &&
    (t.aiAssistantTitle.toLowerCase().includes(search.trim().toLowerCase()) ||
      t.aiAssistantDesc.toLowerCase().includes(search.trim().toLowerCase()) ||
      t.aiChat.title.toLowerCase().includes(search.trim().toLowerCase()) ||
      'ai summary'.includes(search.trim().toLowerCase()) ||
      'ai chat with pdf'.includes(search.trim().toLowerCase()));

  const handleSummarizeRecent = (record: (typeof recentFiles)[number]) => {
    if (!record.blob) return;
    const f = new File([record.blob], record.name, {type: record.mimeType || 'application/pdf'});
    openAiSummaryWithFile(f);
  };

  const handleChatRecent = (record: (typeof recentFiles)[number]) => {
    if (!record.blob) return;
    const f = new File([record.blob], record.name, {type: record.mimeType || 'application/pdf'});
    openAiChatWithFile(f);
  };

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-28 md:pb-14 space-y-6 overflow-x-clip">
      {/* 1. Compact Greeting & PWA Install Action */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          {mode === 'home' ? (
            <p className="text-xs sm:text-sm font-semibold text-[#5B3DF5] dark:text-[#A78BFA] truncate">
              {greeting}
            </p>
          ) : (
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#17132B] dark:text-white leading-tight">
              {t.allTools}
            </h1>
          )}
        </div>
        <div className="shrink-0">
          <PWAInstallButton compact />
        </div>
      </div>

      {/* 2. Hero Card (Home only, when not searching) */}
      {((mode === 'home' && !isSearching) || aiMatchesSearch) && (
        <section aria-label="All-in-One PDF Workspace">
          <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#EFEAFF] via-[#F4F0FF] to-[#E6DEFF] dark:from-[#1E183D] dark:via-[#1B1636] dark:to-[#241C4C] border border-[#DFD5FF] dark:border-[#342B63] p-5 sm:p-7 shadow-lavender">
            {/* Soft ambient decorative circles */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-10 -right-10 w-40 h-40 rounded-full bg-[#5B3DF5]/10 dark:bg-[#8B5CF6]/20 blur-2xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-12 left-1/3 w-36 h-36 rounded-full bg-[#A78BFA]/20 dark:bg-[#5B3DF5]/20 blur-2xl"
            />

            <div className="relative flex items-center justify-between gap-4">
              <div className="space-y-3 min-w-0 max-w-lg">
                <div className="space-y-1">
                  <h1 className="text-[22px] sm:text-3xl font-extrabold tracking-tight text-[#17132B] dark:text-white leading-tight">
                    {language === 'hi' ? 'ऑल-इन-वन PDF वर्कस्पेस' : 'All-in-One PDF Workspace'}
                  </h1>
                  <p className="text-xs sm:text-sm font-medium text-[#544B7A] dark:text-[#C4B5FD]">
                    {language === 'hi'
                      ? `${TOOLS.length} मुफ़्त PDF टूल्स • AI और ऑफ़लाइन तैयार`
                      : `${TOOLS.length} Free PDF Tools • AI & Offline Ready`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setAiMode('summary');
                      onSwitchTab('ai-summary');
                    }}
                    className="min-h-[44px] px-5 rounded-full bg-[#5B3DF5] hover:bg-[#4F32E0] text-white text-sm font-bold shadow-md shadow-[#5B3DF5]/25 active:scale-[0.98] transition inline-flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>{language === 'hi' ? 'AI से पूछें / अपलोड' : 'Ask AI / Upload'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openAiChatWithFile()}
                    className="min-h-[44px] px-4 rounded-full bg-white/90 dark:bg-[#2A2254] hover:bg-white dark:hover:bg-[#332A66] border border-[#DDD3FF] dark:border-[#43377A] text-[#5B3DF5] dark:text-[#DDD6FE] text-xs sm:text-sm font-bold active:scale-[0.98] transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <MessageSquareText className="w-4 h-4 shrink-0" />
                    <span>{language === 'hi' ? 'AI चैट' : 'AI Chat'}</span>
                  </button>
                </div>
              </div>

              {/* Subtle Document Illustration on the right */}
              <div
                aria-hidden="true"
                className="relative shrink-0 hidden xs:flex sm:flex items-center justify-center w-20 h-20 sm:w-28 sm:h-28"
              >
                <div className="absolute inset-0 rounded-3xl bg-white/75 dark:bg-[#28204F]/85 border border-[#E2DAFF] dark:border-[#3E3373] rotate-6 shadow-lavender" />
                <div className="relative w-16 h-20 sm:w-20 sm:h-24 rounded-2xl bg-white dark:bg-[#1E183D] border border-[#DDD3FF] dark:border-[#473B82] shadow-lavender-lg -rotate-3 flex flex-col items-center justify-center gap-1.5 p-2.5">
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-[#7C3AED] to-[#5B3DF5] text-white flex items-center justify-center shadow-sm shadow-[#5B3DF5]/30">
                    <FileCheck2 className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <div className="w-full space-y-1">
                    <div className="h-1.5 w-full rounded-full bg-[#EFEAFF] dark:bg-[#322960]" />
                    <div className="h-1.5 w-3/4 rounded-full bg-[#DDD3FF] dark:bg-[#43367F]" />
                  </div>
                  <span className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-[#10B981] text-white flex items-center justify-center shadow-sm ring-2 ring-white dark:ring-[#1B1636]">
                    <Sparkles className="w-3 h-3" />
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 3. Search Bar */}
      <div className="relative">
        <Search className="w-4.5 h-4.5 text-[#8A82A8] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t.searchPlaceholder}
          aria-label={t.searchPlaceholder}
          className="w-full min-h-[48px] pl-11 pr-11 rounded-2xl bg-white dark:bg-[#1B1636] border border-[#E6E0FA] dark:border-[#2C2552] shadow-lavender text-sm sm:text-[15px] text-[#17132B] dark:text-white placeholder:text-[#8A82A8] focus:outline-none focus:ring-2 focus:ring-[#5B3DF5]/25 focus:border-[#5B3DF5] dark:focus:border-[#8B5CF6] transition"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            aria-label={t.clearAll}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#8A82A8] hover:text-[#17132B] dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* 4. Quick Tools • ज़रूरी टूल्स (Balanced 3-column grid, 2 rows of 3) */}
      {mode === 'home' && !isSearching && (
        <section aria-labelledby="quick-actions-heading" className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2
              id="quick-actions-heading"
              className="text-base sm:text-lg font-extrabold text-[#17132B] dark:text-white tracking-tight"
            >
              {language === 'hi' ? 'ज़रूरी टूल्स' : 'Quick Tools'}
            </h2>
            <button
              type="button"
              onClick={() => onSwitchTab('tools')}
              className="text-xs sm:text-sm font-bold text-[#5B3DF5] dark:text-[#A78BFA] hover:underline whitespace-nowrap shrink-0"
            >
              {t.viewAll} ({TOOLS.length})
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3 sm:gap-4">
            {quickTools.map((tool) => {
              const quickLabel = QUICK_TOOL_LABELS[tool.id];
              const primaryTitle =
                language === 'hi'
                  ? (quickLabel?.hi ?? t.tools[tool.id].title)
                  : (quickLabel?.en ?? t.tools[tool.id].title);
              const secondarySub =
                language === 'hi'
                  ? (quickLabel?.en ?? t.tools[tool.id].shortDesc)
                  : (quickLabel?.hi ?? t.tools[tool.id].shortDesc);
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => openTool(tool.id)}
                  className="group rounded-2xl bg-white dark:bg-[#1B1636] border border-[#EDE8FF] dark:border-[#2C2552] p-3.5 sm:p-5 shadow-lavender hover:shadow-lavender-lg hover:border-[#D4C8FF] dark:hover:border-[#5B3DF5]/60 active:scale-[0.97] transition flex flex-col items-center text-center gap-2.5 min-w-0"
                >
                  <div
                    className={`relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center shrink-0 overflow-hidden ${tool.accentBg} ${tool.accentText}`}
                  >
                    {/* Subtle glossy top sheen */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/30 to-transparent"
                    />
                    <ToolIcon name={tool.iconName} className="relative w-6 h-6 sm:w-7 sm:h-7" />
                  </div>
                  <div className="min-w-0 w-full space-y-0.5">
                    <div className="text-[13px] sm:text-[15px] font-bold text-[#17132B] dark:text-white leading-tight truncate group-hover:text-[#5B3DF5] dark:group-hover:text-[#C4B5FD] transition-colors">
                      {primaryTitle}
                    </div>
                    <p className="text-[11px] sm:text-xs font-medium text-[#6B638C] dark:text-[#A69DC9] truncate">
                      {secondarySub}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 5. More Tools / All Tools Categorized Directory */}
      <section aria-labelledby="all-tools-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2
            id="all-tools-heading"
            className="text-base sm:text-lg font-extrabold text-[#17132B] dark:text-white tracking-tight"
          >
            {mode === 'home' && !isSearching && selectedCategory === 'all' ? t.moreTools : t.allTools}
          </h2>
          {mode === 'home' && !isSearching && (
            <button
              type="button"
              onClick={() => onSwitchTab('tools')}
              className="min-h-[36px] px-2 text-xs sm:text-sm font-bold text-[#5B3DF5] dark:text-[#A78BFA] hover:underline whitespace-nowrap shrink-0"
            >
              {t.viewAll} ({TOOLS.length})
            </button>
          )}
        </div>

        {/* Scrollable Category Pills */}
        <div
          role="tablist"
          aria-label="Tool categories"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0"
        >
          {TOOL_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-[40px] px-4 rounded-full text-xs sm:text-sm font-bold transition whitespace-nowrap shrink-0 border ${
                  active
                    ? 'bg-[#5B3DF5] text-white border-[#5B3DF5] shadow-sm shadow-[#5B3DF5]/25'
                    : 'bg-white dark:bg-[#1B1636] text-[#4C4370] dark:text-[#C4B5FD] border-[#E6E0FA] dark:border-[#2C2552] hover:bg-[#EFEAFF] dark:hover:bg-[#241E46]'
                }`}
              >
                {t.categories[cat]}
              </button>
            );
          })}
        </div>

        {mode === 'tools' && selectedCategory === 'all' && !isSearching ? (
          <div className="space-y-6">
            {groupedAllTools.map((group) => (
              <div key={group.category} className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#4C4370] dark:text-[#C4B5FD]">
                    {t.categories[group.category]}
                  </h3>
                  <span className="text-xs font-semibold text-[#7A719C] dark:text-[#988FC0] tabular-nums">
                    {group.items.length}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {group.items.map((tool) => {
                    const copy = t.tools[tool.id];
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => openTool(tool.id)}
                        className="group text-left rounded-2xl bg-white dark:bg-[#1B1636] border border-[#EDE8FF] dark:border-[#2C2552] p-4 shadow-lavender hover:shadow-lavender-lg hover:border-[#D4C8FF] dark:hover:border-[#5B3DF5]/60 active:scale-[0.99] transition flex items-center gap-3.5 min-h-[78px] min-w-0"
                      >
                        <div
                          className={`relative w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 overflow-hidden ${tool.accentBg} ${tool.accentText}`}
                        >
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/30 to-transparent"
                          />
                          <ToolIcon name={tool.iconName} className="relative w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[15px] font-bold text-[#17132B] dark:text-white group-hover:text-[#5B3DF5] dark:group-hover:text-[#C4B5FD] transition-colors truncate">
                            {copy.title}
                          </div>
                          <p className="mt-0.5 text-xs text-[#6B638C] dark:text-[#A69DC9] line-clamp-2 leading-snug">
                            {copy.shortDesc}
                          </p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#A79EC7] group-hover:text-[#5B3DF5] shrink-0 transition-colors" />
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : filteredTools.length === 0 && !aiMatchesSearch ? (
          <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-8 text-center shadow-lavender">
            <p className="text-base font-bold text-[#17132B] dark:text-white">{t.noToolsFound}</p>
            <p className="mt-1 text-sm text-[#6B638C] dark:text-[#A69DC9]">{t.tryAnotherSearch}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredTools.map((tool) => {
              const copy = t.tools[tool.id];
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => openTool(tool.id)}
                  className="group text-left rounded-2xl bg-white dark:bg-[#1B1636] border border-[#EDE8FF] dark:border-[#2C2552] p-4 shadow-lavender hover:shadow-lavender-lg hover:border-[#D4C8FF] dark:hover:border-[#5B3DF5]/60 active:scale-[0.99] transition flex items-center gap-3.5 min-h-[78px] min-w-0"
                >
                  <div
                    className={`relative w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 overflow-hidden ${tool.accentBg} ${tool.accentText}`}
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/30 to-transparent"
                    />
                    <ToolIcon name={tool.iconName} className="relative w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[15px] font-bold text-[#17132B] dark:text-white group-hover:text-[#5B3DF5] dark:group-hover:text-[#C4B5FD] transition-colors truncate">
                      {copy.title}
                    </div>
                    <p className="mt-0.5 text-xs text-[#6B638C] dark:text-[#A69DC9] line-clamp-2 leading-snug">
                      {copy.shortDesc}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#A79EC7] group-hover:text-[#5B3DF5] shrink-0 transition-colors" />
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 6. Recent Files Section (Home mode) */}
      {mode === 'home' && !isSearching && (
        <section aria-labelledby="recent-files-heading" className="space-y-3">
          <div className="flex items-center justify-between gap-4">
            <h2
              id="recent-files-heading"
              className="text-base sm:text-lg font-extrabold text-[#17132B] dark:text-white tracking-tight"
            >
              {t.recentFiles}
            </h2>
            {recentFiles.length > 0 && (
              <button
                type="button"
                onClick={() => onSwitchTab('files')}
                className="min-h-[36px] px-2 text-xs sm:text-sm font-bold text-[#5B3DF5] dark:text-[#A78BFA] hover:underline whitespace-nowrap"
              >
                {t.viewAll}
              </button>
            )}
          </div>

          {recentFiles.length === 0 ? (
            <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-6 text-center shadow-lavender">
              <div className="w-11 h-11 rounded-2xl bg-[#EFEAFF] dark:bg-[#27204B] text-[#5B3DF5] dark:text-[#A78BFA] flex items-center justify-center mx-auto mb-2.5">
                <FileText className="w-5 h-5" />
              </div>
              <p className="text-[15px] font-bold text-[#17132B] dark:text-white">{t.noRecentFiles}</p>
              <p className="mt-1 text-xs sm:text-sm text-[#6B638C] dark:text-[#A69DC9] max-w-md mx-auto">
                {t.noRecentFilesHint}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {recentFiles.slice(0, 4).map((file) => {
                const isPdf = file.mimeType === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
                const toolTitle =
                  file.toolId === 'ai-summary' ? t.aiSummary.title : t.tools[file.toolId]?.title || file.toolId;
                return (
                  <div
                    key={file.id}
                    className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-4 shadow-lavender space-y-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-[#EFEAFF] dark:bg-[#28204F] text-[#5B3DF5] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-bold text-[#17132B] dark:text-white truncate">{file.name}</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#6B638C] dark:text-[#A69DC9] tabular-nums">
                          <span>{toolTitle}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatBytes(file.size)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDate(file.createdAt, language)}</span>
                          {file.folder && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-[#5B3DF5] dark:text-[#C4B5FD]">
                                {file.folder}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-[#F3F0FF] dark:border-[#272149]">
                      {!file.blob && (
                        <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 px-2.5 py-1 rounded-full">
                          {language === 'hi'
                            ? '20 MB से बड़ी फ़ाइल — स्थानीय कैश में सेव नहीं है'
                            : 'Over 20 MB — not cached locally'}
                        </span>
                      )}
                      {file.blob && (
                        <button
                          type="button"
                          onClick={() => downloadBlob(file.blob!, file.name)}
                          className="min-h-[38px] px-3.5 rounded-full bg-[#5B3DF5] hover:bg-[#4F32E0] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{t.download}</span>
                        </button>
                      )}
                      {file.blob && (
                        <button
                          type="button"
                          onClick={() => {
                            void shareOrDownloadBlob(file.blob!, file.name);
                          }}
                          className="min-h-[38px] px-3.5 rounded-full border border-[#E6E0FA] dark:border-[#352C63] text-[#4C4370] dark:text-[#DDD6FE] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap hover:bg-[#F8F6FF] dark:hover:bg-[#241E46] transition"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span>{t.share}</span>
                        </button>
                      )}
                      {file.blob && isPdf && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleSummarizeRecent(file)}
                            className="min-h-[38px] px-3.5 rounded-full bg-[#EFEAFF] dark:bg-[#28204F] text-[#5B3DF5] dark:text-[#C4B5FD] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap hover:bg-[#E4DCFF] dark:hover:bg-[#322866] transition"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>{t.summarizeWithAi}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleChatRecent(file)}
                            className="min-h-[38px] px-3.5 rounded-full bg-[#ECFDF5] dark:bg-[#0B2E24] text-[#059669] dark:text-[#34D399] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap hover:bg-[#D1FAE5] dark:hover:bg-[#0F3D30] transition"
                          >
                            <MessageSquareText className="w-3.5 h-3.5" />
                            <span>{t.aiChat.ctaLabel}</span>
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          void removeRecentFile(file.id);
                        }}
                        aria-label={t.delete}
                        className="ml-auto min-h-[38px] min-w-[38px] rounded-full text-[#9E96BA] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 7. Privacy & Local Processing Card */}
      {mode === 'home' && !isSearching && (
        <section className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-4 sm:p-5 shadow-lavender flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-2xl bg-[#ECFDF5] dark:bg-[#0B2E24] text-[#10B981] dark:text-[#34D399] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-[14px] sm:text-[15px] font-bold text-[#17132B] dark:text-white">
              {t.privacyBannerTitle}
            </h3>
            <p className="mt-0.5 text-xs sm:text-sm text-[#6B638C] dark:text-[#A69DC9] leading-relaxed">
              {t.privacyBannerBody}
            </p>
          </div>
        </section>
      )}
    </div>
  );
};
