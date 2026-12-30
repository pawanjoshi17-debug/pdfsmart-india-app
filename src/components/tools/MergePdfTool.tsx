import React, {useRef, useState} from 'react';
import {ArrowDown, ArrowUp, FileText, Plus, Trash2} from 'lucide-react';
import {PDFDocument} from 'pdf-lib';
import {useApp} from '../../context/AppContext';
import {formatBytes, validatePdfFile} from '../../lib/fileUtils';
import {FileDropzone} from '../common/FileDropzone';
import {ProgressOverlay} from '../common/ProgressOverlay';
import {ResultCard} from '../common/ResultCard';
import {ToolShell} from '../common/ToolShell';

interface MergeItem {
  id: string;
  file: File;
  pageCount: number;
}

export const MergePdfTool: React.FC = () => {
  const {t, addRecentFile} = useApp();
  const [items, setItems] = useState<MergeItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [progress, setProgress] = useState({active: false, value: 0, message: ''});
  const [result, setResult] = useState<{blob: Blob; fileName: string; pageCount: number} | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const addRef = useRef<HTMLInputElement>(null);

  const handleAddFiles = async (files: File[]) => {
    setError(null);
    setWarning(null);
    const added: MergeItem[] = [];

    for (const file of files) {
      const check = await validatePdfFile(file);
      if (!check.valid) {
        setError(`${file.name}: ${t[check.errorKey as keyof typeof t] as string}`);
        continue;
      }
      if (check.warningKey) setWarning(t[check.warningKey as keyof typeof t] as string);

      try {
        const bytes = await file.arrayBuffer();
        const doc = await PDFDocument.load(bytes);
        added.push({
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          file,
          pageCount: doc.getPageCount(),
        });
      } catch (err: unknown) {
        const msg = (err as Error)?.message || '';
        if (msg.toLowerCase().includes('encrypted')) {
          setError(`${file.name}: ${t.errEncryptedPdf}`);
        } else {
          setError(`${file.name}: ${t.errCorruptedPdf}`);
        }
      }
    }

    if (added.length > 0) {
      setItems((prev) => [...prev, ...added]);
      setResult(null);
    }
  };

  const move = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= items.length) return;
    setItems((prev) => {
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const remove = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleMerge = async () => {
    if (items.length < 2) {
      setError(t.merge.needTwoFiles);
      return;
    }
    setError(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setProgress({active: true, value: 5, message: t.processing});

    try {
      const merged = await PDFDocument.create();
      let totalPages = 0;

      for (let i = 0; i < items.length; i++) {
        if (controller.signal.aborted) throw new Error('CANCELLED');
        const item = items[i];
        setProgress({
          active: true,
          value: Math.round(((i + 0.5) / items.length) * 85),
          message: `${item.file.name} (${i + 1}/${items.length})`,
        });

        const srcBytes = await item.file.arrayBuffer();
        const srcDoc = await PDFDocument.load(srcBytes);
        const indices = srcDoc.getPageIndices();
        const copiedPages = await merged.copyPages(srcDoc, indices);
        copiedPages.forEach((p) => merged.addPage(p));
        totalPages += copiedPages.length;
      }

      if (controller.signal.aborted) throw new Error('CANCELLED');
      setProgress({active: true, value: 95, message: t.processing});
      const outBytes = await merged.save();
      const blob = new Blob([new Uint8Array(outBytes)], {type: 'application/pdf'});
      const fileName = `PDFSmart_Merged_${new Date().toISOString().slice(0, 10)}.pdf`;

      await addRecentFile({
        name: fileName,
        toolId: 'merge-pdf',
        mimeType: 'application/pdf',
        size: blob.size,
        pageCount: totalPages,
        blob,
      });

      setResult({blob, fileName, pageCount: totalPages});
    } catch (err: unknown) {
      if ((err as Error)?.message === 'CANCELLED') setError(t.errCancelled);
      else setError(t.errGeneric);
    } finally {
      setProgress({active: false, value: 0, message: ''});
      abortRef.current = null;
    }
  };

  const totalPages = items.reduce((acc, i) => acc + i.pageCount, 0);

  return (
    <ToolShell toolId="merge-pdf" error={error} warning={warning}>
      {result ? (
        <ResultCard
          fileName={result.fileName}
          blob={result.blob}
          pageCount={result.pageCount}
          onReset={() => {
            setItems([]);
            setResult(null);
            setError(null);
            setWarning(null);
          }}
        />
      ) : (
        <>
          {items.length === 0 ? (
            <FileDropzone
              accept="application/pdf,.pdf"
              multiple
              label={t.selectPdfs}
              onFilesSelected={(files) => {
                void handleAddFiles(files);
              }}
            />
          ) : (
            <>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {t.merge.orderHint} ·{' '}
                <strong className="text-slate-900 dark:text-white tabular-nums">
                  {t.merge.totalPages}: {totalPages}
                </strong>
              </p>

              <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                {items.map((item, idx) => (
                  <div key={item.id} className="px-4 py-3 flex items-center gap-3">
                    <span className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 tabular-nums">
                      {idx + 1}
                    </span>
                    <FileText className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{item.file.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatBytes(item.file.size)} · {item.pageCount} {t.pages}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => move(idx, -1)}
                        disabled={idx === 0}
                        aria-label={t.moveUp}
                        className="min-h-[40px] min-w-[38px] rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 flex items-center justify-center"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => move(idx, 1)}
                        disabled={idx === items.length - 1}
                        aria-label={t.moveDown}
                        className="min-h-[40px] min-w-[38px] rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 flex items-center justify-center"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(item.id)}
                        aria-label={t.remove}
                        className="min-h-[40px] min-w-[38px] rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <ProgressOverlay
                active={progress.active}
                progress={progress.value}
                message={progress.message}
                onCancel={() => abortRef.current?.abort()}
              />

              <div className="flex flex-wrap items-center gap-3">
                <input
                  ref={addRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  multiple
                  onChange={(e) => {
                    if (e.target.files) void handleAddFiles(Array.from(e.target.files));
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={progress.active}
                  onClick={() => addRef.current?.click()}
                  className="min-h-[48px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1B1636] text-slate-800 dark:text-slate-100 text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t.addMore}</span>
                </button>
                <button
                  type="button"
                  disabled={progress.active}
                  onClick={() => setItems([])}
                  className="min-h-[48px] px-4 rounded-xl text-slate-600 dark:text-slate-400 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {t.clearAll}
                </button>
                <button
                  type="button"
                  disabled={progress.active || items.length < 2}
                  onClick={() => {
                    void handleMerge();
                  }}
                  className="flex-1 sm:flex-none sm:ml-auto min-h-[48px] px-6 rounded-xl bg-[#5B3DF5] text-white text-sm font-bold hover:bg-[#4F32E0] active:scale-[0.98] transition disabled:opacity-50 whitespace-nowrap"
                >
                  {t.merge.mergeNow} ({items.length})
                </button>
              </div>
            </>
          )}
        </>
      )}
    </ToolShell>
  );
};
