import React from 'react';
import {AlertTriangle, ArrowLeft, ShieldCheck} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {TOOLS} from '../../data/tools';
import {ToolId} from '../../types';
import {ToolIcon} from '../layout/ToolIcon';

interface ToolShellProps {
  toolId: ToolId;
  error?: string | null;
  warning?: string | null;
  children: React.ReactNode;
}

export const ToolShell: React.FC<ToolShellProps> = ({toolId, error, warning, children}) => {
  const {t, closeTool} = useApp();
  const def = TOOLS.find((item) => item.id === toolId);
  const copy = t.tools[toolId];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-28 md:pb-12 overflow-x-clip">
      <div className="flex items-center gap-3 mb-5">
        <button
          type="button"
          onClick={closeTool}
          aria-label={t.back}
          className="min-h-[42px] min-w-[42px] rounded-full border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] text-[#17132B] dark:text-white hover:bg-[#EFEAFF] dark:hover:bg-[#27204B] flex items-center justify-center shrink-0 transition shadow-lavender"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        {def && (
          <div
            className={`relative w-10 h-10 rounded-xl flex items-center justify-center shrink-0 overflow-hidden ${def.accentBg} ${def.accentText}`}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/30 to-transparent"
            />
            <ToolIcon name={def.iconName} className="relative w-5 h-5" />
          </div>
        )}

        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-extrabold text-[#17132B] dark:text-white truncate">{copy.title}</h1>
          <p className="text-xs sm:text-sm text-[#6B638C] dark:text-[#A69DC9] line-clamp-1">{copy.hint}</p>
        </div>
      </div>

      {warning && (
        <div
          role="alert"
          className="mb-4 rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 flex items-start gap-2.5 text-sm text-amber-900 dark:text-amber-200"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{warning}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 flex items-start gap-2.5 text-sm text-rose-800 dark:text-rose-200"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="space-y-5">{children}</div>

      <div className="mt-8 pt-4 border-t border-[#EDE8FF] dark:border-[#2C2552] flex items-center gap-2 text-xs text-[#6B638C] dark:text-[#A69DC9]">
        <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" />
        <span>{t.privacyShort}</span>
      </div>
    </div>
  );
};
