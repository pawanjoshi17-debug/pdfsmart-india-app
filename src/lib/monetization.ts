import {MonetizationConfig, SubscriptionTier} from '../types';

/**
 * Monetization Architecture for PDFSmart India
 *
 * - Advertisements remain strictly disabled until a valid AdMob SDK integration
 *   (via @capacitor-community/admob on Android) and Google UMP consent flow are live.
 * - Premium upgrades are never faked or hardcoded as successful. Real purchases
 *   must flow through Google Play Billing (via Capacitor Billing plugin or TWA
 *   Digital Goods API) with server-side receipt verification.
 */
export interface AdProviderAdapter {
  readonly isInitialized: boolean;
  readonly consentStatus: 'unknown' | 'obtained' | 'declined';
  initialize(): Promise<void>;
  showBanner(placementId: string): Promise<boolean>;
  hideBanner(): Promise<void>;
}

export interface BillingProviderAdapter {
  readonly isAvailable: boolean;
  getCurrentTier(): Promise<SubscriptionTier>;
  launchPurchaseFlow(
    productId: string,
    lang?: 'en' | 'hi',
  ): Promise<{status: 'unavailable' | 'cancelled' | 'verified'; message: string}>;
  restorePurchases(lang?: 'en' | 'hi'): Promise<{status: 'unavailable' | 'restored' | 'none'; message: string}>;
}

export const defaultMonetizationConfig: MonetizationConfig = {
  currentTier: 'free',
  adsEnabled: false,
  consentObtained: false,
  adMobAppIdConfigured: false,
  playBillingConfigured: false,
};

export const adMobAdapter: AdProviderAdapter = {
  isInitialized: false,
  consentStatus: 'unknown',
  async initialize() {
    // Integration point for @capacitor-community/admob + UMP Consent SDK
  },
  async showBanner() {
    // Disabled until valid AdMob SDK + consent flow are integrated
    return false;
  },
  async hideBanner() {
    // No-op while disabled
  },
};

export const playBillingAdapter: BillingProviderAdapter = {
  isAvailable: false,
  async getCurrentTier() {
    return 'free';
  },
  async launchPurchaseFlow(_productId: string, lang: 'en' | 'hi' = 'en') {
    return {
      status: 'unavailable',
      message:
        lang === 'hi'
          ? 'Google Play Billing केवल पैक किए गए Android Play Store ऐप में उपलब्ध है। अभी सभी मुख्य टूल्स आपके ब्राउज़र में लोकली उपलब्ध हैं।'
          : 'Google Play Billing is only active in the packaged Android Play Store build. All core tools are currently available to use locally in your browser.',
    };
  },
  async restorePurchases(lang: 'en' | 'hi' = 'en') {
    return {
      status: 'unavailable',
      message:
        lang === 'hi'
          ? 'खरीदारी पुनर्स्थापित करने के लिए सक्रिय Google Play Store Android ऐप आवश्यक है।'
          : 'Purchase restoration requires an active Google Play Store Android installation.',
    };
  },
};
