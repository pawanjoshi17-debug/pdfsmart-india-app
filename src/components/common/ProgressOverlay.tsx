import React from 'react';
import {Loader2, X} from 'lucide-react';
import {useApp} from '../../context/AppContext';

interface ProgressOverlayProps {
  active: boolean;
  progress: number;
  message: string;
  onCancel?: () => void;
}

export const ProgressOverlay: React.FC<ProgressOverlayProps> = ({active, progress, message, onCancel}) => {
  const {t} = useApp();
  if (!active) return null;

  const clamped = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <div className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-5 shadow-lavender">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Loader2 className="w-5 h-5 text-[#5B3DF5] dark:text-[#A78BFA] animate-spin shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#17132B] dark:text-white truncate">{message || t.processing}</p>
            <p className="text-xs text-[#6B638C] dark:text-[#A69DC9] tabular-nums">{clamped}%</p>
          </div>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[40px] px-4 py-2 rounded-full border border-[#E6E0FA] dark:border-[#352C63] text-xs font-bold text-[#544B7A] dark:text-[#DDD6FE] hover:bg-[#EFEAFF] dark:hover:bg-[#241E46] inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition"
          >
            <X className="w-3.5 h-3.5" />
            <span>{t.cancel}</span>
          </button>
        )}
      </div>
      <div className="mt-3 h-2 w-full rounded-full bg-[#EFEAFF] dark:bg-[#28204F] overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-[#7C3AED] to-[#5B3DF5] transition-all duration-150 rounded-full"
          style={{width: `${clamped}%`}}
        />
      </div>
    </div>
  );
};
