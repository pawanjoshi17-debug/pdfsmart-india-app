import React, {useRef, useState} from 'react';
import {Camera, Upload} from 'lucide-react';
import {useApp} from '../../context/AppContext';

interface FileDropzoneProps {
  accept: string;
  multiple?: boolean;
  label?: string;
  sublabel?: string;
  allowCamera?: boolean;
  onFilesSelected: (files: File[]) => void;
  disabled?: boolean;
}

export const FileDropzone: React.FC<FileDropzoneProps> = ({
  accept,
  multiple = false,
  label,
  sublabel,
  allowCamera = false,
  onFilesSelected,
  disabled = false,
}) => {
  const {t, language} = useApp();
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files;
    if (list && list.length > 0) {
      onFilesSelected(Array.from(list));
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (disabled) return;
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      onFilesSelected(multiple ? files : [files[0]]);
    }
  };

  const buttonLabel = label
    ? language === 'hi'
      ? multiple
        ? 'फ़ाइलें चुनें'
        : 'फ़ाइल चुनें'
      : multiple
        ? 'Browse Files'
        : 'Browse File'
    : multiple
      ? t.selectFiles
      : t.selectFile;

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`rounded-3xl border-2 border-dashed p-6 sm:p-8 text-center transition-colors shadow-lavender ${
        dragging
          ? 'border-[#5B3DF5] bg-[#EFEAFF]/70 dark:bg-[#28204F]/60'
          : 'border-[#D8CEFF] dark:border-[#382F68] bg-white dark:bg-[#1B1636] hover:border-[#A78BFA] dark:hover:border-[#6D28D9]'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={handleChange}
        disabled={disabled}
        className="hidden"
      />
      {allowCamera && (
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleChange}
          disabled={disabled}
          className="hidden"
        />
      )}

      <div className="mx-auto w-13 h-13 rounded-2xl bg-[#EFEAFF] dark:bg-[#28204F] text-[#5B3DF5] dark:text-[#A78BFA] flex items-center justify-center mb-3">
        <Upload className="w-6 h-6" />
      </div>

      <p className="text-base font-bold text-[#17132B] dark:text-white">
        {label || (multiple ? t.selectFiles : t.selectFile)}
      </p>
      <p className="mt-1 text-sm text-[#6B638C] dark:text-[#A69DC9]">{sublabel || t.dropOrTap}</p>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          className="min-h-[46px] px-6 py-2.5 rounded-full bg-[#5B3DF5] hover:bg-[#4F32E0] text-white text-sm font-bold active:scale-[0.98] transition disabled:opacity-50 whitespace-nowrap shadow-md shadow-[#5B3DF5]/25"
        >
          {buttonLabel}
        </button>

        {allowCamera && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => cameraRef.current?.click()}
            className="min-h-[46px] px-5 py-2.5 rounded-full border border-[#E6E0FA] dark:border-[#352C63] bg-[#F8F6FF] dark:bg-[#241E46] text-[#5B3DF5] dark:text-[#DDD6FE] text-sm font-bold hover:bg-[#EFEAFF] dark:hover:bg-[#2E2659] active:scale-[0.98] transition inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Camera className="w-4 h-4" />
            <span>{t.captureCamera}</span>
          </button>
        )}
      </div>
    </div>
  );
};
