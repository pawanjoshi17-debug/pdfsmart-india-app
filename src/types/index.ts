export type Language = 'en' | 'hi';

export type ThemeMode = 'light' | 'dark' | 'system';

export type MainTab = 'home' | 'tools' | 'ai-summary' | 'files' | 'settings';

export type ToolCategory = 'convert' | 'organize' | 'edit' | 'scan' | 'security';

export type ToolId =
  | 'image-to-pdf'
  | 'pdf-to-images'
  | 'merge-pdf'
  | 'split-pdf'
  | 'compress-pdf'
  | 'document-scanner'
  | 'ocr'
  | 'organize-pdf'
  | 'annotate-pdf'
  | 'watermark'
  | 'signature'
  | 'protect-pdf'
  | 'unlock-pdf'
  | 'passport-photo'
  | 'id-card'
  | 'redact-pdf';

export interface ToolDefinition {
  id: ToolId;
  category: ToolCategory;
  iconName: string;
  accentBg: string;
  accentText: string;
  isQuickAction?: boolean;
  isPremiumFeature?: boolean;
}

export interface RecentFileRecord {
  id: string;
  name: string;
  toolId: ToolId | 'ai-summary';
  mimeType: string;
  size: number;
  originalSize?: number;
  pageCount?: number;
  folder?: string;
  createdAt: number;
  blob?: Blob;
}

export type AiWorkspaceMode = 'summary' | 'chat';

export interface AiSummaryReport {
  documentType: string;
  title: string;
  summary: string;
  keyPoints: string[];
  importantInfo: {label: string; value: string}[];
  keywords: string[];
}

export interface AiSummaryHistoryRecord {
  id: string;
  fileName: string;
  fileSize: number;
  pageCount: number;
  createdAt: number;
  updatedAt: number;
  primaryLang: Language;
  reports: Partial<Record<Language, AiSummaryReport>>;
}

export interface AiChatFact {
  fact: string;
  page: number;
  documentName: string;
}

export interface AiChatPageRef {
  page: number;
  documentName: string;
  snippet: string;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  foundInDocument?: boolean;
  extractedFacts?: AiChatFact[];
  explanation?: string;
  pageReferences?: AiChatPageRef[];
  followUpQuestions?: string[];
  chunkedNote?: {pagesAnalyzed: number; totalPages: number};
  isWelcome?: boolean;
  isError?: boolean;
}

export interface SavedSignature {
  id: string;
  name: string;
  dataUrl: string;
  createdAt: number;
}

export type SubscriptionTier = 'free' | 'premium';

export interface MonetizationConfig {
  currentTier: SubscriptionTier;
  adsEnabled: boolean;
  consentObtained: boolean;
  adMobAppIdConfigured: boolean;
  playBillingConfigured: boolean;
}

export interface ProcessingState {
  active: boolean;
  progress: number; // 0 to 100
  message: string;
}
