import React, {useState} from 'react';
import {
  Check,
  CreditCard,
  FileText,
  Globe,
  HelpCircle,
  Info,
  Monitor,
  Moon,
  Shield,
  Smartphone,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {playBillingAdapter} from '../../lib/monetization';
import {ThemeMode} from '../../types';
import {PWAInstallButton} from '../layout/PWAInstallButton';

const APP_VERSION = '1.0.0-pwa';

export const SettingsScreen: React.FC = () => {
  const {t, language, setLanguage, theme, setTheme, clearRecentFiles, recentFiles, replayOnboarding} = useApp();
  const [historyMsg, setHistoryMsg] = useState<string | null>(null);
  const [billingMsg, setBillingMsg] = useState<string | null>(null);
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | 'support' | null>(null);

  const handleClearHistory = async () => {
    await clearRecentFiles();
    setHistoryMsg(t.settings.historyCleared);
    window.setTimeout(() => setHistoryMsg(null), 4000);
  };

  const handleBillingAction = async (type: 'upgrade' | 'restore') => {
    const res =
      type === 'upgrade'
        ? await playBillingAdapter.launchPurchaseFlow('pdfsmart_premium_monthly', language)
        : await playBillingAdapter.restorePurchases(language);
    setBillingMsg(res.message);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-5 pb-28 md:pb-14 space-y-5">
      <h1 className="text-[26px] sm:text-3xl font-extrabold tracking-tight text-[#17132B] dark:text-white">
        {t.settings.title}
      </h1>

      {/* Language & Theme */}
      <section className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-5 space-y-5 shadow-lavender">
        <h2 className="text-[15px] font-bold text-[#17132B] dark:text-white">{t.settings.appearance}</h2>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#EFEAFF] dark:bg-[#28204F] text-[#5B3DF5] dark:text-[#A78BFA] flex items-center justify-center">
              <Globe className="w-4.5 h-4.5" />
            </div>
            <span className="text-[15px] font-medium text-[#17132B] dark:text-white">{t.settings.language}</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[#EFEAFF] dark:bg-[#120E24] sm:w-56">
            {(
              [
                {id: 'en', label: 'English'},
                {id: 'hi', label: 'हिन्दी'},
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLanguage(opt.id)}
                className={`min-h-[38px] px-3 rounded-full text-[13px] font-bold transition whitespace-nowrap ${
                  language === opt.id
                    ? 'bg-[#5B3DF5] text-white shadow-sm shadow-[#5B3DF5]/25'
                    : 'text-[#544B7A] dark:text-[#C4B5FD] hover:text-[#17132B] dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-[#F3F0FF] dark:border-[#29224E] pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#EFEAFF] dark:bg-[#28204F] text-[#5B3DF5] dark:text-[#A78BFA] flex items-center justify-center">
              <Sun className="w-4.5 h-4.5" />
            </div>
            <span className="text-[15px] font-medium text-[#17132B] dark:text-white">{t.settings.theme}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-full bg-[#EFEAFF] dark:bg-[#120E24] sm:w-76">
            {(
              [
                {id: 'light', label: t.settings.themeLight, icon: <Sun className="w-3.5 h-3.5" />},
                {id: 'dark', label: t.settings.themeDark, icon: <Moon className="w-3.5 h-3.5" />},
                {id: 'system', label: t.settings.themeSystem, icon: <Monitor className="w-3.5 h-3.5" />},
              ] as {id: ThemeMode; label: string; icon: React.ReactNode}[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTheme(opt.id)}
                className={`min-h-[38px] px-2.5 rounded-full text-xs font-bold transition inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                  theme === opt.id
                    ? 'bg-[#5B3DF5] text-white shadow-sm shadow-[#5B3DF5]/25'
                    : 'text-[#544B7A] dark:text-[#C4B5FD] hover:text-[#17132B] dark:hover:text-white'
                }`}
              >
                {opt.icon}
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* PWA Install & Android Packaging Info */}
      <section className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-5 space-y-4 shadow-lavender">
        <div className="flex items-center gap-2.5">
          <Smartphone className="w-5 h-5 text-[#5B3DF5] dark:text-[#A78BFA]" />
          <h2 className="text-[15px] font-bold text-[#17132B] dark:text-white">{t.settings.installSection}</h2>
        </div>

        <PWAInstallButton />

        <div className="rounded-2xl bg-[#F8F6FF] dark:bg-[#120E24] border border-[#EAE4FF] dark:border-[#2B244E] p-4 space-y-1.5">
          <p className="text-[13px] font-bold text-[#17132B] dark:text-white">{t.settings.pwaVsApkTitle}</p>
          <p className="text-[13px] text-[#6B638C] dark:text-[#A69DC9] leading-relaxed">{t.settings.pwaVsApkBody}</p>
        </div>
      </section>

      {/* Free vs Premium Tier */}
      <section className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-5 space-y-4 shadow-lavender">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <CreditCard className="w-5 h-5 text-[#5B3DF5] dark:text-[#A78BFA]" />
            <h2 className="text-[15px] font-bold text-[#17132B] dark:text-white">{t.settings.plansSection}</h2>
          </div>
          <span className="text-[13px] font-semibold text-[#6B638C] dark:text-[#A69DC9]">
            {t.settings.currentPlan}: <strong className="text-[#5B3DF5] dark:text-[#C4B5FD]">{t.settings.freeTier}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div className="rounded-2xl border border-[#EAE4FF] dark:border-[#2B244E] bg-white dark:bg-[#1B1636] p-4 space-y-2.5">
            <p className="text-[15px] font-bold text-[#17132B] dark:text-white">{t.settings.freeTier}</p>
            <ul className="space-y-2 text-[13px] text-[#544B7A] dark:text-[#C4B5FD]">
              {t.settings.freeFeatures.map((feat, i) => (
                <li key={i} className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-[#DDD3FF] dark:border-[#3E3373] bg-[#F8F6FF] dark:bg-[#241E46] p-4 space-y-2.5">
            <p className="text-[15px] font-bold text-[#17132B] dark:text-white">{t.settings.premiumTier}</p>
            <ul className="space-y-2 text-[13px] text-[#544B7A] dark:text-[#DDD6FE]">
              {t.settings.premiumFeatures.map((feat, i) => (
                <li key={i} className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#5B3DF5] dark:text-[#A78BFA] shrink-0 mt-0.5" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              void handleBillingAction('upgrade');
            }}
            className="min-h-[44px] px-5 py-2 rounded-full bg-[#5B3DF5] hover:bg-[#4F32E0] text-white text-[13px] font-bold shadow-sm shadow-[#5B3DF5]/25 transition whitespace-nowrap"
          >
            {t.settings.upgradeCta}
          </button>
          <button
            type="button"
            onClick={() => {
              void handleBillingAction('restore');
            }}
            className="min-h-[44px] px-5 py-2 rounded-full border border-[#E6E0FA] dark:border-[#352C63] text-[#4C4370] dark:text-[#DDD6FE] text-[13px] font-semibold hover:bg-[#EFEAFF] dark:hover:bg-[#241E46] transition whitespace-nowrap"
          >
            {t.settings.restorePurchases}
          </button>
        </div>

        {billingMsg && (
          <p className="text-[13px] text-[#4C4370] dark:text-[#DDD6FE] bg-[#F8F6FF] dark:bg-[#120E24] rounded-xl px-3.5 py-2.5 border border-[#EAE4FF] dark:border-[#2B244E]">
            {billingMsg}
          </p>
        )}

        <p className="text-[13px] text-[#6B638C] dark:text-[#A69DC9]">{t.settings.adsDisabledNote}</p>
      </section>

      {/* Local Storage & Clear History */}
      <section className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-5 space-y-3 shadow-lavender">
        <h2 className="text-[15px] font-bold text-[#17132B] dark:text-white">{t.settings.storageSection}</h2>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-[13px] text-[#6B638C] dark:text-[#A69DC9]">{t.settings.clearHistoryConfirm}</p>
          <button
            type="button"
            disabled={recentFiles.length === 0}
            onClick={() => {
              void handleClearHistory();
            }}
            className="min-h-[42px] px-4 rounded-full border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-[13px] font-bold hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-40 inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap transition"
          >
            <Trash2 className="w-4 h-4" />
            <span>{t.settings.clearHistory}</span>
          </button>
        </div>
        {historyMsg && <p className="text-[13px] font-semibold text-[#10B981]">{historyMsg}</p>}
      </section>

      {/* Legal, Support & Version */}
      <section className="rounded-2xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] divide-y divide-[#F3F0FF] dark:divide-[#29224E] overflow-hidden shadow-lavender">
        <button
          type="button"
          onClick={() => setLegalModal('privacy')}
          className="w-full min-h-[54px] px-5 flex items-center justify-between text-left hover:bg-[#F8F6FF] dark:hover:bg-[#241E46] transition"
        >
          <span className="flex items-center gap-3 text-[15px] font-medium text-[#17132B] dark:text-white">
            <Shield className="w-4 h-4 text-[#10B981]" />
            {t.settings.privacyPolicy}
          </span>
          <Info className="w-4 h-4 text-[#A79EC7]" />
        </button>

        <button
          type="button"
          onClick={() => setLegalModal('terms')}
          className="w-full min-h-[54px] px-5 flex items-center justify-between text-left hover:bg-[#F8F6FF] dark:hover:bg-[#241E46] transition"
        >
          <span className="flex items-center gap-3 text-[15px] font-medium text-[#17132B] dark:text-white">
            <FileText className="w-4 h-4 text-[#5B3DF5] dark:text-[#A78BFA]" />
            {t.settings.termsOfService}
          </span>
          <Info className="w-4 h-4 text-[#A79EC7]" />
        </button>

        <button
          type="button"
          onClick={() => setLegalModal('support')}
          className="w-full min-h-[54px] px-5 flex items-center justify-between text-left hover:bg-[#F8F6FF] dark:hover:bg-[#241E46] transition"
        >
          <span className="flex items-center gap-3 text-[15px] font-medium text-[#17132B] dark:text-white">
            <HelpCircle className="w-4 h-4 text-[#5B3DF5] dark:text-[#A78BFA]" />
            {t.settings.support}
          </span>
          <Info className="w-4 h-4 text-[#A79EC7]" />
        </button>

        <button
          type="button"
          onClick={replayOnboarding}
          className="w-full min-h-[54px] px-5 flex items-center justify-between text-left hover:bg-[#F8F6FF] dark:hover:bg-[#241E46] transition"
        >
          <span className="flex items-center gap-3 text-[15px] font-medium text-[#17132B] dark:text-white">
            <Smartphone className="w-4 h-4 text-[#5B3DF5] dark:text-[#A78BFA]" />
            {t.onboarding.replayLabel}
          </span>
          <Info className="w-4 h-4 text-[#A79EC7]" />
        </button>

        <div className="min-h-[54px] px-5 flex items-center justify-between text-[15px]">
          <span className="text-[#6B638C] dark:text-[#A69DC9]">{t.settings.appVersion}</span>
          <span className="font-mono text-[13px] font-semibold text-[#17132B] dark:text-white">{APP_VERSION}</span>
        </div>
      </section>

      {/* Legal / Support Modal */}
      {legalModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0E0B1A]/65 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg max-h-[80vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#1B1636] border border-[#EDE8FF] dark:border-[#2C2552] p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#F3F0FF] dark:border-[#29224E]">
              <h3 className="text-base font-bold text-[#17132B] dark:text-white">
                {legalModal === 'privacy'
                  ? t.settings.privacyPolicy
                  : legalModal === 'terms'
                    ? t.settings.termsOfService
                    : t.settings.support}
              </h3>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                aria-label={t.close}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[#6B638C] hover:bg-[#EFEAFF] dark:hover:bg-[#241E46]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm text-[#4C4370] dark:text-[#DDD6FE] leading-relaxed">
              {legalModal === 'privacy' && (
                language === 'hi' ? (
                  <>
                    <p>
                      <strong>लोकल-फर्स्ट प्रोसेसिंग:</strong> PDFSmart India के सभी 16 मुख्य PDF टूल (मर्ज, स्प्लिट,
                      कम्प्रेस, कन्वर्ट, स्कैन, OCR, वॉटरमार्क, एनोटेट, साइन, प्रोटेक्ट, अनलॉक, पासपोर्ट फोटो, ID कार्ड,
                      मास्क/रेडैक्ट) सीधे आपके ब्राउज़र में प्रोसेस होते हैं।
                    </p>
                    <p>
                      <strong>वैकल्पिक AI सारांश और AI चैट:</strong> केवल तभी जब आप स्पष्ट रूप से सहमति देते हैं और AI
                      दस्तावेज़ सारांश या PDF के साथ AI चैट का उपयोग करते हैं, निकाला गया टेक्स्ट HTTPS के माध्यम से
                      सर्वर-साइड AI एंडपॉइंट पर भेजा जाता है। आपकी मूल PDF फ़ाइलें हमारे सर्वर पर कभी स्टोर नहीं होती हैं।
                    </p>
                    <p>
                      <strong>स्थानीय इतिहास नियंत्रण:</strong> हाल ही में बनाई गई फ़ाइलें, फ़ोल्डर और सहेजे गए हस्ताक्षर
                      केवल आपके ब्राउज़र के IndexedDB और localStorage में रखे जाते हैं। आप किसी भी आइटम को हटा सकते हैं या
                      पूरा इतिहास कभी भी साफ़ कर सकते हैं।
                    </p>
                    <p>
                      <a
                        href="/privacy.html"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#5B3DF5] dark:text-[#A78BFA] font-bold underline"
                      >
                        पूर्ण गोपनीयता नीति पेज खोलें
                      </a>
                    </p>
                  </>
                ) : (
                  <>
                    <p>
                      <strong>Local-First Processing:</strong> PDFSmart India processes all 16 core PDF tools (merge,
                      split, compress, convert, scan, OCR, watermark, annotate, sign, protect, unlock, passport photo,
                      ID card, redact/mask) directly inside your browser.
                    </p>
                    <p>
                      <strong>Optional AI Summary &amp; AI Chat with PDF:</strong> Only when you explicitly grant
                      consent and trigger AI Document Summary or AI Chat with PDF is the extracted text sent over HTTPS
                      to the server-side AI endpoint. Original PDF files are never stored on our server.
                    </p>
                    <p>
                      <strong>Local History Control:</strong> Recently created outputs, folders, and saved signatures
                      are stored strictly in your browser&apos;s IndexedDB and localStorage so you can re-download or
                      share them. You can delete individual items or clear all history anytime.
                    </p>
                    <p>
                      <a
                        href="/privacy.html"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#5B3DF5] dark:text-[#A78BFA] font-bold underline"
                      >
                        Open standalone Privacy Policy page
                      </a>
                    </p>
                  </>
                )
              )}
              {legalModal === 'terms' && (
                language === 'hi' ? (
                  <>
                    <p>
                      PDFSmart India एक स्थानीय दस्तावेज़ उपयोगिता ऐप है। इन टूल्स से प्रोसेस की गई सभी फ़ाइलों का पूरा
                      स्वामित्व और ज़िम्मेदारी आपकी होती है।
                    </p>
                    <p>
                      <strong>केवल अधिकृत उपयोग:</strong> अनलॉक PDF टूल का उपयोग केवल उन्हीं दस्तावेज़ों पर करें जिनका
                      स्वामित्व आपके पास है या जिन्हें सही पासवर्ड से अनलॉक करने की आपके पास कानूनी अनुमति है।
                    </p>
                    <p>
                      <strong>डेटा सुरक्षा:</strong> महत्वपूर्ण कानूनी, वित्तीय या पहचान दस्तावेज़ों को बदलने या कम्प्रेस
                      करने से पहले हमेशा उनका बैकअप सुरक्षित रखें।
                    </p>
                    <p>
                      <a
                        href="/terms.html"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#5B3DF5] dark:text-[#A78BFA] font-bold underline"
                      >
                        पूर्ण सेवा की शर्तें पेज खोलें
                      </a>
                    </p>
                  </>
                ) : (
                  <>
                    <p>
                      PDFSmart India is provided as a local document productivity utility. You retain full ownership and
                      responsibility for all files processed with these tools.
                    </p>
                    <p>
                      <strong>Authorized Use Only:</strong> The Unlock PDF tool must only be used on documents that you
                      own or have explicit legal authorization to unlock using the valid password.
                    </p>
                    <p>
                      <strong>Data Safety:</strong> Always keep backups of critical legal, financial, or identity
                      documents before modifying or compressing them.
                    </p>
                    <p>
                      <a
                        href="/terms.html"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#5B3DF5] dark:text-[#A78BFA] font-bold underline"
                      >
                        Open standalone Terms of Service page
                      </a>
                    </p>
                  </>
                )
              )}
              {legalModal === 'support' && (
                language === 'hi' ? (
                  <>
                    <p>
                      <strong>PDF में मदद चाहिए?</strong> ज़्यादातर त्रुटियाँ तब आती हैं जब फ़ाइल पासवर्ड-लॉक हो, खराब हो
                      गई हो, या मोबाइल ब्राउज़र की मेमोरी सीमा (100 MB) से बड़ी हो।
                    </p>
                    <p>
                      पासवर्ड-लॉक की गई PDF को मर्ज, स्प्लिट या कम्प्रेस करने से पहले अनलॉक PDF टूल से सही पासवर्ड डालकर
                      अनलॉक करें।
                    </p>
                    <p>
                      सहायता के लिए संपर्क करें:{' '}
                      <a
                        href="mailto:pawanjoshi17@gmail.com"
                        className="text-[#5B3DF5] dark:text-[#A78BFA] font-bold underline"
                      >
                        pawanjoshi17@gmail.com
                      </a>
                    </p>
                    <p>
                      Android TWA / Play Store पैकेजिंग चरणों के लिए प्रोजेक्ट में <code>twa/README.md</code> देखें।
                    </p>
                  </>
                ) : (
                  <>
                    <p>
                      <strong>Need help with a PDF?</strong> Most errors occur when a file is password-locked,
                      corrupted, or exceeds mobile browser memory (100 MB limit).
                    </p>
                    <p>
                      For password-locked PDFs, unlock them first with your password using the Unlock PDF tool before
                      merging, splitting, or compressing.
                    </p>
                    <p>
                      Contact support:{' '}
                      <a
                        href="mailto:pawanjoshi17@gmail.com"
                        className="text-[#5B3DF5] dark:text-[#A78BFA] font-bold underline"
                      >
                        pawanjoshi17@gmail.com
                      </a>
                    </p>
                    <p>
                      For Android TWA / Play Store packaging steps, see <code>twa/README.md</code> in the project.
                    </p>
                  </>
                )
              )}
            </div>

            <button
              type="button"
              onClick={() => setLegalModal(null)}
              className="mt-6 w-full min-h-[46px] rounded-full bg-[#5B3DF5] text-white text-sm font-bold shadow-md shadow-[#5B3DF5]/25"
            >
              {t.close}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
