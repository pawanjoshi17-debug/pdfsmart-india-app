import React, {useState} from 'react';
import {CheckCircle2, Download, Share, WifiOff, X} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {useOnlineStatus, usePWAInstall} from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({compact = false}) => {
  const {t, language} = useApp();
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    if (compact) return null;
    return (
      <div className="inline-flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>{t.settings.installedLabel}</span>
      </div>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-full bg-[#5B3DF5] hover:bg-[#4F32E0] text-white font-bold shadow-sm shadow-[#5B3DF5]/25 active:scale-[0.98] transition whitespace-nowrap shrink-0 min-h-[40px] ${
          compact ? 'px-3.5 py-2 text-xs' : 'px-5 py-2.5 text-sm min-h-[44px]'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{t.settings.installApp}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-full border border-[#E6E0FA] dark:border-[#352C63] bg-white dark:bg-[#1B1636] text-[#5B3DF5] dark:text-[#DDD6FE] font-bold hover:bg-[#EFEAFF] dark:hover:bg-[#241E46] transition whitespace-nowrap shrink-0 min-h-[40px] ${
            compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-sm min-h-[44px]'
          }`}
        >
          <Share className="w-4 h-4 shrink-0" />
          <span>{t.settings.installIos}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0E0B1A]/65 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#1B1636] border border-[#EDE8FF] dark:border-[#2C2552] p-6 shadow-2xl">
              <div className="flex items-center justify-between gap-4">
                <h3 className="text-base font-bold text-[#17132B] dark:text-white">{t.settings.installIos}</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label={t.close}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[#6B638C] hover:bg-[#EFEAFF] dark:hover:bg-[#241E46]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm text-[#544B7A] dark:text-[#DDD6FE] list-decimal pl-5">
                {language === 'hi' ? (
                  <>
                    <li>Safari ब्राउज़र टूलबार में Share आइकन पर टैप करें।</li>
                    <li>नीचे स्क्रॉल करें और &ldquo;Add to Home Screen&rdquo; चुनें।</li>
                    <li>PDFSmart India को ऐप की तरह चलाने के लिए Add पर टैप करें।</li>
                  </>
                ) : (
                  <>
                    <li>Tap the Share icon in the Safari browser toolbar.</li>
                    <li>Scroll down and select Add to Home Screen.</li>
                    <li>Tap Add to launch PDFSmart India like a standalone app.</li>
                  </>
                )}
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[46px] rounded-full bg-[#5B3DF5] text-white text-sm font-bold shadow-md shadow-[#5B3DF5]/25"
              >
                {t.close}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  if (compact) return null;

  return (
    <p className="text-xs text-slate-500 dark:text-slate-400">
      {language === 'hi'
        ? 'इस ऐप को Android में Chrome या डेस्कटॉप में Edge/Chrome में खोलें और ब्राउज़र मेनू (“Install app” / “Add to Home screen”) से इंस्टॉल करें।'
        : 'Open this app in Chrome on Android or Edge/Chrome on Desktop and use the browser menu (“Install app” / “Add to Home screen”) to install.'}
    </p>
  );
};

export const OfflineIndicator: React.FC = () => {
  const {t} = useApp();
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-5 left-4 right-4 md:left-auto md:right-5 md:max-w-sm z-50 flex items-center gap-2.5 rounded-xl bg-amber-600 text-white px-4 py-2.5 text-xs font-medium shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>{t.settings.offlineBanner}</span>
    </div>
  );
};
