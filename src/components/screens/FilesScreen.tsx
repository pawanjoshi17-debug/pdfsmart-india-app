import React, {useMemo, useState} from 'react';
import {
  Check,
  Download,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  MessageSquareText,
  Pencil,
  Search,
  Share2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {downloadBlob, formatBytes, formatDate, shareOrDownloadBlob} from '../../lib/fileUtils';
import {RecentFileRecord} from '../../types';

export const FilesScreen: React.FC = () => {
  const {
    t,
    language,
    recentFiles,
    renameRecentFile,
    moveRecentFileToFolder,
    removeRecentFile,
    clearRecentFiles,
    folders,
    createFolder,
    openAiSummaryWithFile,
    openAiChatWithFile,
  } = useApp();
  const [query, setQuery] = useState('');
  const [selectedFolder, setSelectedFolder] = useState<string>('__all__');
  const [confirmClear, setConfirmClear] = useState(false);
  const [renameTarget, setRenameTarget] = useState<RecentFileRecord | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [moveTarget, setMoveTarget] = useState<RecentFileRecord | null>(null);
  const [newFolderName, setNewFolderName] = useState('');

  const openRenameModal = (file: RecentFileRecord) => {
    setRenameTarget(file);
    setRenameValue(file.name);
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget) return;
    const trimmed = renameValue.trim();
    if (!trimmed) return;
    await renameRecentFile(renameTarget.id, trimmed);
    setRenameTarget(null);
    setRenameValue('');
  };

  const handleMoveToFolder = async (folder?: string) => {
    if (!moveTarget) return;
    await moveRecentFileToFolder(moveTarget.id, folder);
    setMoveTarget(null);
    setNewFolderName('');
  };

  const handleCreateAndMove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveTarget) return;
    const cleaned = newFolderName.trim().slice(0, 40);
    if (!cleaned) return;
    createFolder(cleaned);
    await moveRecentFileToFolder(moveTarget.id, cleaned);
    setMoveTarget(null);
    setNewFolderName('');
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return recentFiles.filter((f) => {
      if (selectedFolder !== '__all__' && f.folder !== selectedFolder) return false;
      if (!q) return true;
      const toolLabel = f.toolId === 'ai-summary' ? t.aiSummary.title : t.tools[f.toolId]?.title || '';
      return (
        f.name.toLowerCase().includes(q) ||
        toolLabel.toLowerCase().includes(q) ||
        (f.folder || '').toLowerCase().includes(q)
      );
    });
  }, [recentFiles, query, selectedFolder, t]);

  const totalBytes = useMemo(() => recentFiles.reduce((acc, f) => acc + (f.blob ? f.blob.size : 0), 0), [recentFiles]);

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-28 md:pb-14 space-y-5 overflow-x-clip">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#17132B] dark:text-white tracking-tight">{t.recentFiles}</h1>
          <p className="mt-0.5 text-xs sm:text-sm text-[#6B638C] dark:text-[#A69DC9] tabular-nums">
            {recentFiles.length} {language === 'hi' ? 'फ़ाइलें' : 'files'} · {formatBytes(totalBytes)}
          </p>
        </div>

        {recentFiles.length > 0 && (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="min-h-[40px] px-4 py-2 rounded-full border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-[#1B1636] text-rose-600 dark:text-rose-400 text-xs font-bold hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-2 whitespace-nowrap transition"
          >
            <Trash2 className="w-4 h-4" />
            <span>{t.clearAll}</span>
          </button>
        )}
      </div>

      {/* Horizontally Scrollable Folder Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
        <button
          type="button"
          onClick={() => setSelectedFolder('__all__')}
          className={`min-h-[40px] px-4 rounded-full text-xs sm:text-sm font-bold border whitespace-nowrap shrink-0 transition ${
            selectedFolder === '__all__'
              ? 'bg-[#5B3DF5] text-white border-[#5B3DF5] shadow-sm shadow-[#5B3DF5]/25'
              : 'bg-white dark:bg-[#1B1636] text-[#4C4370] dark:text-[#C4B5FD] border-[#E6E0FA] dark:border-[#2C2552] hover:bg-[#EFEAFF]'
          }`}
        >
          {t.allFolders}
        </button>
        {folders.map((folder) => {
          const active = selectedFolder === folder;
          return (
            <button
              key={folder}
              type="button"
              onClick={() => setSelectedFolder(folder)}
              className={`min-h-[40px] px-4 rounded-full text-xs sm:text-sm font-bold border whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition ${
                active
                  ? 'bg-[#5B3DF5] text-white border-[#5B3DF5] shadow-sm shadow-[#5B3DF5]/25'
                  : 'bg-white dark:bg-[#1B1636] text-[#4C4370] dark:text-[#C4B5FD] border-[#E6E0FA] dark:border-[#2C2552] hover:bg-[#EFEAFF]'
              }`}
            >
              <Folder className="w-3.5 h-3.5 shrink-0" />
              <span>{folder}</span>
            </button>
          );
        })}
      </div>

      {confirmClear && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-rose-950 dark:text-rose-200">{t.settings.clearHistoryConfirm}</p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="min-h-[40px] px-4 rounded-full bg-white dark:bg-[#1B1636] border border-[#E6E0FA] dark:border-[#352C63] text-xs font-bold text-[#4C4370] dark:text-[#DDD6FE]"
            >
              {t.cancel}
            </button>
            <button
              type="button"
              onClick={async () => {
                await clearRecentFiles();
                setConfirmClear(false);
              }}
              className="min-h-[40px] px-4 rounded-full bg-rose-600 text-white text-xs font-bold hover:bg-rose-700"
            >
              {t.delete}
            </button>
          </div>
        </div>
      )}

      {recentFiles.length > 0 && (
        <div className="relative">
          <Search className="w-4 h-4 text-[#8A82A8] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={language === 'hi' ? 'फ़ाइल नाम या फ़ोल्डर से खोजें...' : 'Filter files by name or folder...'}
            className="w-full min-h-[48px] pl-11 pr-4 rounded-2xl bg-white dark:bg-[#1B1636] border border-[#E6E0FA] dark:border-[#2C2552] shadow-lavender text-sm text-[#17132B] dark:text-white placeholder:text-[#8A82A8] focus:outline-none focus:ring-2 focus:ring-[#5B3DF5]/25 focus:border-[#5B3DF5]"
          />
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-10 text-center shadow-lavender">
          <div className="w-12 h-12 rounded-2xl bg-[#EFEAFF] dark:bg-[#28204F] text-[#5B3DF5] dark:text-[#A78BFA] flex items-center justify-center mx-auto mb-3">
            <FileText className="w-6 h-6" />
          </div>
          <p className="text-base font-bold text-[#17132B] dark:text-white">{t.noRecentFiles}</p>
          <p className="mt-1 text-sm text-[#6B638C] dark:text-[#A69DC9] max-w-md mx-auto">{t.noRecentFilesHint}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((file) => {
            const isPdf = file.mimeType === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
            const toolLabel = file.toolId === 'ai-summary' ? t.aiSummary.title : t.tools[file.toolId]?.title;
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
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#6B638C] dark:text-[#A69DC9] tabular-nums">
                      <span>{toolLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatBytes(file.size)}</span>
                      {file.pageCount ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            {file.pageCount} {t.pages}
                          </span>
                        </>
                      ) : null}
                      <span aria-hidden="true">·</span>
                      <span>{formatDate(file.createdAt, language)}</span>
                      {file.folder && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#5B3DF5] dark:text-[#C4B5FD]">{file.folder}</span>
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
                    <>
                      <button
                        type="button"
                        onClick={() => downloadBlob(file.blob!, file.name)}
                        className="min-h-[38px] px-3.5 rounded-full bg-[#5B3DF5] hover:bg-[#4F32E0] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{t.download}</span>
                      </button>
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
                    </>
                  )}
                  {file.blob && isPdf && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          openAiSummaryWithFile(new File([file.blob!], file.name, {type: 'application/pdf'}))
                        }
                        className="min-h-[38px] px-3.5 rounded-full bg-[#EFEAFF] dark:bg-[#28204F] text-[#5B3DF5] dark:text-[#C4B5FD] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap hover:bg-[#E4DCFF] transition"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{t.summarizeWithAi}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openAiChatWithFile(new File([file.blob!], file.name, {type: 'application/pdf'}))
                        }
                        className="min-h-[38px] px-3.5 rounded-full bg-[#ECFDF5] dark:bg-[#0B2E24] text-[#059669] dark:text-[#34D399] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap hover:bg-[#D1FAE5] transition"
                      >
                        <MessageSquareText className="w-3.5 h-3.5" />
                        <span>{t.aiChat.ctaLabel}</span>
                      </button>
                    </>
                  )}
                  <div className="ml-auto flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openRenameModal(file)}
                      aria-label={language === 'hi' ? 'नाम बदलें' : 'Rename'}
                      title={language === 'hi' ? 'नाम बदलें' : 'Rename'}
                      className="min-h-[38px] min-w-[38px] rounded-full text-[#7C739C] hover:text-[#5B3DF5] hover:bg-[#EFEAFF] dark:hover:bg-[#28204F] dark:hover:text-[#C4B5FD] flex items-center justify-center transition"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMoveTarget(file);
                        setNewFolderName('');
                      }}
                      aria-label={language === 'hi' ? 'फ़ोल्डर में ले जाएँ' : 'Move to folder'}
                      title={language === 'hi' ? 'फ़ोल्डर में ले जाएँ' : 'Move to folder'}
                      className="min-h-[38px] min-w-[38px] rounded-full text-[#7C739C] hover:text-[#5B3DF5] hover:bg-[#EFEAFF] dark:hover:bg-[#28204F] dark:hover:text-[#C4B5FD] flex items-center justify-center transition"
                    >
                      <FolderInput className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void removeRecentFile(file.id);
                      }}
                      aria-label={t.delete}
                      title={t.delete}
                      className="min-h-[38px] min-w-[38px] rounded-full text-[#9E96BA] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Rename Modal */}
      {renameTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="rename-modal-title"
          className="fixed inset-0 z-50 bg-[#17132B]/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
          onClick={() => setRenameTarget(null)}
        >
          <form
            onSubmit={handleRenameSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#1B1636] border border-[#EDE8FF] dark:border-[#2C2552] shadow-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 id="rename-modal-title" className="text-base font-extrabold text-[#17132B] dark:text-white">
                {language === 'hi' ? 'फ़ाइल का नाम बदलें' : 'Rename File'}
              </h2>
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                aria-label={t.cancel}
                className="w-8 h-8 rounded-full text-[#7C739C] hover:bg-[#EFEAFF] dark:hover:bg-[#28204F] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              autoFocus
              maxLength={120}
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              placeholder={language === 'hi' ? 'नया फ़ाइल नाम लिखें...' : 'Enter new file name...'}
              className="w-full min-h-[46px] px-4 rounded-xl bg-[#F8F6FF] dark:bg-[#141028] border border-[#E6E0FA] dark:border-[#352C63] text-sm text-[#17132B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#5B3DF5]/30 focus:border-[#5B3DF5]"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="min-h-[40px] px-4 rounded-full border border-[#E6E0FA] dark:border-[#352C63] text-xs font-bold text-[#4C4370] dark:text-[#DDD6FE] hover:bg-[#F8F6FF] dark:hover:bg-[#241E46]"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={!renameValue.trim()}
                className="min-h-[40px] px-5 rounded-full bg-[#5B3DF5] hover:bg-[#4F32E0] disabled:opacity-50 text-white text-xs font-bold transition"
              >
                {language === 'hi' ? 'सहेजें' : 'Save Name'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Move to Folder Modal */}
      {moveTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="move-modal-title"
          className="fixed inset-0 z-50 bg-[#17132B]/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
          onClick={() => setMoveTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#1B1636] border border-[#EDE8FF] dark:border-[#2C2552] shadow-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 id="move-modal-title" className="text-base font-extrabold text-[#17132B] dark:text-white">
                  {language === 'hi' ? 'फ़ोल्डर में ले जाएँ' : 'Move to Folder'}
                </h2>
                <p className="text-xs text-[#6B638C] dark:text-[#A69DC9] truncate">{moveTarget.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setMoveTarget(null)}
                aria-label={t.cancel}
                className="w-8 h-8 rounded-full text-[#7C739C] hover:bg-[#EFEAFF] dark:hover:bg-[#28204F] flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
              <button
                type="button"
                onClick={() => {
                  void handleMoveToFolder(undefined);
                }}
                className={`w-full min-h-[42px] px-3.5 rounded-xl border text-left text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 transition ${
                  !moveTarget.folder
                    ? 'bg-[#EFEAFF] dark:bg-[#28204F] border-[#5B3DF5]/40 text-[#5B3DF5] dark:text-[#C4B5FD]'
                    : 'bg-white dark:bg-[#141028] border-[#EDE8FF] dark:border-[#2C2552] text-[#4C4370] dark:text-[#DDD6FE] hover:bg-[#F8F6FF] dark:hover:bg-[#241E46]'
                }`}
              >
                <span>{language === 'hi' ? 'कोई फ़ोल्डर नहीं (Unfiled)' : 'No Folder (Unfiled)'}</span>
                {!moveTarget.folder && <Check className="w-4 h-4 shrink-0" />}
              </button>
              {folders.map((folder) => {
                const isCurrent = moveTarget.folder === folder;
                return (
                  <button
                    key={folder}
                    type="button"
                    onClick={() => {
                      void handleMoveToFolder(folder);
                    }}
                    className={`w-full min-h-[42px] px-3.5 rounded-xl border text-left text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 transition ${
                      isCurrent
                        ? 'bg-[#EFEAFF] dark:bg-[#28204F] border-[#5B3DF5]/40 text-[#5B3DF5] dark:text-[#C4B5FD]'
                        : 'bg-white dark:bg-[#141028] border-[#EDE8FF] dark:border-[#2C2552] text-[#4C4370] dark:text-[#DDD6FE] hover:bg-[#F8F6FF] dark:hover:bg-[#241E46]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0 truncate">
                      <Folder className="w-4 h-4 shrink-0" />
                      <span className="truncate">{folder}</span>
                    </span>
                    {isCurrent && <Check className="w-4 h-4 shrink-0" />}
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={handleCreateAndMove}
              className="pt-3 border-t border-[#F3F0FF] dark:border-[#272149] flex items-center gap-2"
            >
              <input
                type="text"
                maxLength={40}
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder={language === 'hi' ? 'नया फ़ोल्डर बनाएँ...' : 'New folder name...'}
                className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#F8F6FF] dark:bg-[#141028] border border-[#E6E0FA] dark:border-[#352C63] text-xs sm:text-sm text-[#17132B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#5B3DF5]/30 focus:border-[#5B3DF5]"
              />
              <button
                type="submit"
                disabled={!newFolderName.trim()}
                className="min-h-[42px] px-3.5 rounded-xl bg-[#5B3DF5] hover:bg-[#4F32E0] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition"
              >
                <FolderPlus className="w-4 h-4" />
                <span>{language === 'hi' ? 'बनाएँ' : 'Add'}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
