import React from 'react';
import {FolderClock, Home, LayoutGrid, Moon, Settings, Sparkles, Sun} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {MainTab} from '../../types';
import {IndiaFlagAccent, LogoMark} from './Logo';

interface NavigationProps {
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
}

export const TopBar: React.FC<NavigationProps> = ({activeTab, onSelectTab}) => {
  const {language, setLanguage, resolvedDark, setTheme, t, closeTool, activeTool} = useApp();

  const handleNav = (tab: MainTab) => {
    if (activeTool) closeTool();
    onSelectTab(tab);
  };

  const toggleTheme = () => {
    setTheme(resolvedDark ? 'light' : 'dark');
  };

  return (
    <header className="sticky top-0 z-30 pt-safe bg-white/90 dark:bg-[#120F24]/90 backdrop-blur-lg border-b border-[#ECE8FF] dark:border-[#2A2347]">
      <div className="max-w-6xl mx-auto h-14 px-4 sm:px-6 flex items-center justify-between gap-3 min-w-0">
        {/* Left: Purple-gradient app icon + PDFSmart India + subtle flag accent */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="flex items-center gap-2 min-h-[44px] whitespace-nowrap shrink-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3DF5] rounded-xl"
        >
          <LogoMark size={32} />
          <span className="text-[16px] sm:text-[17px] font-extrabold tracking-tight text-[#17132B] dark:text-white inline-flex items-center gap-1.5">
            <span>
              PDFSmart <span className="text-[#5B3DF5] dark:text-[#A78BFA]">India</span>
            </span>
            <IndiaFlagAccent />
          </span>
        </button>

        {/* Center: Desktop single-line nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-semibold">
          {(
            [
              {id: 'home', label: t.navHome},
              {id: 'tools', label: t.navTools},
              {id: 'ai-summary', label: language === 'hi' ? 'AI सहायक' : 'AI Assistant'},
              {id: 'files', label: t.navFiles},
              {id: 'settings', label: t.navSettings},
            ] as {id: MainTab; label: string}[]
          ).map((item) => {
            const active = !activeTool && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`min-h-[44px] px-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#5B3DF5] text-[#5B3DF5] dark:border-[#A78BFA] dark:text-[#C4B5FD] font-bold'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-[#17132B] dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right: Sleek pill EN | हिन्दी toggle + compact theme icon */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div
            role="group"
            aria-label={t.settings.language}
            className="inline-flex items-center p-0.5 rounded-full bg-[#EFEAFF] dark:bg-[#221C3D] border border-[#E2D9FF] dark:border-[#342B59]"
          >
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`min-h-[32px] px-2.5 rounded-full text-[11px] font-bold transition whitespace-nowrap ${
                language === 'en'
                  ? 'bg-[#5B3DF5] text-white shadow-sm shadow-[#5B3DF5]/30'
                  : 'text-[#4B4173] dark:text-[#C4B5FD] hover:text-[#17132B] dark:hover:text-white'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLanguage('hi')}
              className={`min-h-[32px] px-2.5 rounded-full text-[11px] font-bold transition whitespace-nowrap ${
                language === 'hi'
                  ? 'bg-[#5B3DF5] text-white shadow-sm shadow-[#5B3DF5]/30'
                  : 'text-[#4B4173] dark:text-[#C4B5FD] hover:text-[#17132B] dark:hover:text-white'
              }`}
            >
              हिन्दी
            </button>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={resolvedDark ? t.settings.themeLight : t.settings.themeDark}
            className="min-h-[36px] min-w-[36px] rounded-full bg-[#EFEAFF] dark:bg-[#221C3D] border border-[#E2D9FF] dark:border-[#342B59] text-[#5B3DF5] dark:text-[#C4B5FD] hover:bg-[#E4DCFF] dark:hover:bg-[#2E2650] flex items-center justify-center transition"
          >
            {resolvedDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </header>
  );
};

export const BottomNav: React.FC<NavigationProps> = ({activeTab, onSelectTab}) => {
  const {t, activeTool, closeTool} = useApp();

  const items: {id: MainTab; label: string; icon: React.ReactNode}[] = [
    {id: 'home', label: t.navHome, icon: <Home className="w-[20px] h-[20px]" />},
    {id: 'tools', label: t.navTools, icon: <LayoutGrid className="w-[20px] h-[20px]" />},
    {id: 'ai-summary', label: t.navAi, icon: <Sparkles className="w-[20px] h-[20px]" />},
    {id: 'files', label: t.navFiles, icon: <FolderClock className="w-[20px] h-[20px]" />},
    {id: 'settings', label: t.navSettings, icon: <Settings className="w-[20px] h-[20px]" />},
  ];

  return (
    <nav
      aria-label="Primary"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#141026]/95 backdrop-blur-lg border-t border-[#ECE8FF] dark:border-[#2A2347] shadow-[0_-6px_24px_rgba(91,61,245,0.06)] pb-safe"
    >
      <div className="grid grid-cols-5 h-[62px] max-w-lg mx-auto px-1">
        {items.map((item) => {
          const isActive = !activeTool && activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (activeTool) closeTool();
                onSelectTab(item.id);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded-xl transition-colors px-1 min-w-0 ${
                isActive
                  ? 'text-[#5B3DF5] dark:text-[#A78BFA] font-bold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-[#17132B] dark:hover:text-white font-medium'
              }`}
            >
              <span
                className={`w-10 h-7 rounded-full flex items-center justify-center transition-colors ${
                  isActive ? 'bg-[#EFEAFF] dark:bg-[#2A2050] text-[#5B3DF5] dark:text-[#C4B5FD]' : ''
                }`}
              >
                {item.icon}
              </span>
              <span className="text-[11px] leading-none truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
