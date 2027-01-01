import React from 'react';
import {CheckCircle2, Download, FileText, RotateCcw, Share2} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {downloadBlob, formatBytes, shareOrDownloadBlob} from '../../lib/fileUtils';

interface ResultCardProps {
  fileName: string;
  blob: Blob;
  originalSize?: number;
  pageCount?: number;
  note?: string;
  onReset: () => void;
}

export const ResultCard: React.FC<ResultCardProps> = ({
  fileName,
  blob,
  originalSize,
  pageCount,
  note,
  onReset,
}) => {
  const {t, language} = useApp();

  const savedBytes = originalSize ? originalSize - blob.size : 0;
  const savedPct = originalSize && savedBytes > 0 ? Math.round((savedBytes / originalSize) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Top Emerald Success Banner Pill */}
      <div className="flex items-center justify-center">
        <div
          role="status"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#ECFDF5] dark:bg-[#0B2E24] border border-[#A7F3D0] dark:border-emerald-800/60 text-[#059669] dark:text-[#34D399] text-xs sm:text-sm font-bold shadow-xs"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{language === 'hi' ? 'प्रक्रिया पूर्ण — आपकी फ़ाइल तैयार है!' : 'Done — Your file is ready!'}</span>
        </div>
      </div>

      {/* File Summary Card */}
      <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-5 sm:p-6 shadow-lavender space-y-5">
        <div className="flex items-center gap-4">
          <div className="w-13 h-13 rounded-2xl bg-gradient-to-br from-[#8B5CF6] to-[#5B3DF5] text-white flex items-center justify-center shrink-0 shadow-sm shadow-[#5B3DF5]/30">
            <FileText className="w-6 h-6" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-extrabold text-[#17132B] dark:text-white break-all leading-snug">
              {fileName}
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#6B638C] dark:text-[#A69DC9] tabular-nums">
              <span className="font-semibold text-[#17132B] dark:text-[#EDE9FE]">{formatBytes(blob.size)}</span>
              {originalSize !== undefined && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {t.originalSize}: {formatBytes(originalSize)}
                  </span>
                </>
              )}
              {savedPct > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="px-2 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-[#0B2E24] font-bold text-[#059669] dark:text-[#34D399]">
                    -{savedPct}% ({formatBytes(savedBytes)})
                  </span>
                </>
              )}
              {pageCount !== undefined && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {pageCount} {t.pages}
                  </span>
                </>
              )}
            </div>
            {note && <p className="mt-1.5 text-xs text-[#6B638C] dark:text-[#A69DC9]">{note}</p>}
          </div>
        </div>

        {/* Full-Width Royal Purple Primary CTA + Secondary Actions */}
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => {
              void shareOrDownloadBlob(blob, fileName);
            }}
            className="w-full min-h-[50px] px-5 rounded-full bg-[#5B3DF5] hover:bg-[#4F32E0] text-white text-sm font-bold shadow-md shadow-[#5B3DF5]/25 active:scale-[0.98] transition inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Share2 className="w-4.5 h-4.5 shrink-0" />
            <span>{language === 'hi' ? 'सुरक्षित करें और शेयर करें' : 'Save & Share'}</span>
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => downloadBlob(blob, fileName)}
              className="flex-1 min-h-[44px] px-4 rounded-full border border-[#E6E0FA] dark:border-[#352C63] bg-[#F8F6FF] dark:bg-[#241E46] text-[#5B3DF5] dark:text-[#DDD6FE] text-xs sm:text-sm font-bold hover:bg-[#EFEAFF] dark:hover:bg-[#2E2659] active:scale-[0.98] transition inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{t.download}</span>
            </button>

            <button
              type="button"
              onClick={onReset}
              className="flex-1 min-h-[44px] px-4 rounded-full border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] text-[#544B7A] dark:text-[#C4B5FD] text-xs sm:text-sm font-semibold hover:bg-[#F8F6FF] dark:hover:bg-[#241E46] transition inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>{t.processAnother}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
