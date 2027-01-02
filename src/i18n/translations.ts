import {Language, ToolCategory, ToolId} from '../types';

export interface TranslationDictionary {
  appName: string;
  tagline: string;
  privacyShort: string;
  privacyBannerTitle: string;
  privacyBannerBody: string;
  searchPlaceholder: string;
  quickActions: string;
  allTools: string;
  recentFiles: string;
  viewAll: string;
  noRecentFiles: string;
  noRecentFilesHint: string;
  noToolsFound: string;
  tryAnotherSearch: string;
  // Nav
  navHome: string;
  navTools: string;
  navAi: string;
  navFiles: string;
  navSettings: string;
  // Home greeting & AI Assistant
  greetingMorning: string;
  greetingAfternoon: string;
  greetingEvening: string;
  moreTools: string;
  aiAssistantTitle: string;
  aiAssistantDesc: string;
  aiAssistantCta: string;
  summarizeWithAi: string;
  allFolders: string;
  onboarding: {
    kicker: string;
    title: string;
    subtitle: string;
    feature1Title: string;
    feature1Desc: string;
    feature2Title: string;
    feature2Desc: string;
    feature3Title: string;
    feature3Desc: string;
    getStarted: string;
    replayLabel: string;
  };
  aiSummary: {
    title: string;
    subtitle: string;
    selectPdf: string;
    orPasteText: string;
    pastePlaceholder: string;
    consentNote: string;
    generateBtn: string;
    analyzing: string;
    docPreview: string;
    summaryHeading: string;
    keyPointsHeading: string;
    importantInfoHeading: string;
    keywordsHeading: string;
    downloadReport: string;
    saveToFolder: string;
    chooseFolderTitle: string;
    newFolderPlaceholder: string;
    createFolder: string;
    savedToFolder: string;
    noTextLayer: string;
    runLocalOcr: string;
    wordsExtracted: string;
    emptyFacts: string;
  };
  aiChat: {
    tabLabel: string;
    summaryTabLabel: string;
    title: string;
    subtitle: string;
    ctaLabel: string;
    selectPdf: string;
    addAnotherPdf: string;
    replacePdf: string;
    removePdf: string;
    maxDocsHint: string;
    welcomeMessage: string;
    inputPlaceholder: string;
    send: string;
    suggestedHeading: string;
    suggestedQuestions: string[];
    followUpsHeading: string;
    extractedFactsHeading: string;
    aiExplanationHeading: string;
    pageRefsHeading: string;
    clearChat: string;
    newPdfChat: string;
    endSessionClear: string;
    copyAnswer: string;
    typingStatus: string;
    extractingStatus: string;
    ocrRunningStatus: string;
    scannedDetectedTitle: string;
    scannedDetectedBody: string;
    ocrLangLabel: string;
    runOcrBtn: string;
    ocrDoneNote: string;
    consentTitle: string;
    consentBody: string;
    consentCheckbox: string;
    consentRequiredAlert: string;
    privacySessionNote: string;
    passwordTitle: string;
    passwordDesc: string;
    passwordPlaceholder: string;
    unlockAndRead: string;
    showPreview: string;
    hidePreview: string;
    pagesAnalyzedNote: string;
    notFoundFallback: string;
    sessionClearedNotice: string;
  };
  // Categories
  categories: Record<'all' | ToolCategory, string>;
  // Tool metadata
  tools: Record<ToolId, {title: string; shortDesc: string; hint: string}>;
  // Common actions
  back: string;
  selectFile: string;
  selectFiles: string;
  selectPdf: string;
  selectPdfs: string;
  selectImages: string;
  captureCamera: string;
  dropOrTap: string;
  addMore: string;
  clearAll: string;
  remove: string;
  cancel: string;
  close: string;
  download: string;
  downloadAllZip: string;
  share: string;
  copyText: string;
  copied: string;
  reset: string;
  processAnother: string;
  processing: string;
  completed: string;
  pages: string;
  page: string;
  originalSize: string;
  outputSize: string;
  savedPercent: string;
  noReduction: string;
  rotateLeft: string;
  rotateRight: string;
  moveUp: string;
  moveDown: string;
  delete: string;
  apply: string;
  save: string;
  preview: string;
  undo: string;
  // Errors & validation
  errEmptyFile: string;
  errFileTooLarge: string;
  errInvalidPdf: string;
  errInvalidImage: string;
  errReadFailed: string;
  errEncryptedPdf: string;
  errWrongPassword: string;
  errCorruptedPdf: string;
  errCancelled: string;
  errGeneric: string;
  warnLargeFile: string;
  // Tool-specific strings
  img2pdf: {
    pageSize: string;
    fitImage: string;
    margin: string;
    noMargin: string;
    smallMargin: string;
    mediumMargin: string;
    crop: string;
    cropTop: string;
    cropBottom: string;
    cropLeft: string;
    cropRight: string;
    resetCrop: string;
    generatePdf: string;
  };
  pdf2img: {
    format: string;
    resolution: string;
    standard: string;
    high: string;
    ultra: string;
    convertPages: string;
    renderedImages: string;
    pageRangeOptional: string;
    allPagesPlaceholder: string;
  };
  merge: {
    needTwoFiles: string;
    mergeNow: string;
    totalPages: string;
    orderHint: string;
  };
  split: {
    modeRanges: string;
    modeEveryN: string;
    modeAllSingle: string;
    rangeLabel: string;
    rangePlaceholder: string;
    rangeHelp: string;
    everyNLabel: string;
    splitNow: string;
    invalidRange: string;
  };
  compress: {
    presetLossless: string;
    presetLosslessDesc: string;
    presetBalanced: string;
    presetBalancedDesc: string;
    presetMaximum: string;
    presetMaximumDesc: string;
    compressNow: string;
    noReductionTitle: string;
    noReductionDesc: string;
    downloadOriginal: string;
  };
  scanner: {
    openCamera: string;
    stopCamera: string;
    capturePhoto: string;
    importGallery: string;
    autoDetect: string;
    applyPerspective: string;
    filterOriginal: string;
    filterColor: string;
    filterGrayscale: string;
    filterBw: string;
    dragCornersHint: string;
    scannedPages: string;
    exportPdf: string;
    cameraDenied: string;
    addCurrentPage: string;
  };
  ocr: {
    selectInput: string;
    languageLabel: string;
    langEng: string;
    langHin: string;
    langBoth: string;
    startOcr: string;
    extractedText: string;
    downloadTxt: string;
    firstLoadNote: string;
    pageRangeLabel: string;
    emptyResult: string;
  };
  organize: {
    instructions: string;
    duplicate: string;
    restoreAll: string;
    savePdf: string;
    keepOnePage: string;
  };
  annotate: {
    toolText: string;
    toolHighlight: string;
    toolDraw: string;
    toolSelect: string;
    textInputPlaceholder: string;
    addTextOnPage: string;
    color: string;
    size: string;
    clearPage: string;
    exportAnnotated: string;
    tapToPlaceHint: string;
    dragToHighlightHint: string;
    drawHint: string;
  };
  watermark: {
    modeText: string;
    modeImage: string;
    watermarkText: string;
    uploadLogo: string;
    opacity: string;
    fontSize: string;
    rotation: string;
    position: string;
    posCenter: string;
    posTiled: string;
    posTopRight: string;
    posBottomRight: string;
    applyWatermark: string;
  };
  signature: {
    tabDraw: string;
    tabType: string;
    tabUpload: string;
    savedSignatures: string;
    saveSignature: string;
    signatureName: string;
    typePlaceholder: string;
    clearPad: string;
    useSignature: string;
    placeHint: string;
    scaleLabel: string;
    targetPage: string;
    applySignature: string;
    noSavedYet: string;
  };
  protect: {
    userPassword: string;
    confirmPassword: string;
    passwordPlaceholder: string;
    allowPrint: string;
    allowCopy: string;
    protectNow: string;
    passwordMismatch: string;
    passwordTooShort: string;
    localEncryptNote: string;
    strengthWeak: string;
    strengthMedium: string;
    strengthStrong: string;
  };
  unlock: {
    authCheckbox: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    unlockNow: string;
    alreadyUnlocked: string;
    authRequired: string;
    passwordRequiredNote: string;
  };
  passport: {
    selectPhoto: string;
    presetIndiaPassport: string;
    presetPanCard: string;
    presetAadhaarStamp: string;
    presetUsPassport: string;
    presetCustom: string;
    widthMm: string;
    heightMm: string;
    backgroundLabel: string;
    bgOriginal: string;
    bgWhite: string;
    bgLightBlue: string;
    bgOffWhite: string;
    bgTolerance: string;
    zoom: string;
    sheetSize: string;
    copies: string;
    cutGuides: string;
    downloadPdfSheet: string;
    downloadJpgSheet: string;
    downloadSinglePhoto: string;
  };
  // Settings & PWA & Monetization
  settings: {
    title: string;
    appearance: string;
    language: string;
    theme: string;
    themeLight: string;
    themeDark: string;
    themeSystem: string;
    installSection: string;
    installApp: string;
    installedLabel: string;
    installIos: string;
    pwaVsApkTitle: string;
    pwaVsApkBody: string;
    plansSection: string;
    currentPlan: string;
    freeTier: string;
    premiumTier: string;
    freeFeatures: string[];
    premiumFeatures: string[];
    upgradeCta: string;
    restorePurchases: string;
    adsDisabledNote: string;
    storageSection: string;
    clearHistory: string;
    clearHistoryConfirm: string;
    historyCleared: string;
    legalSection: string;
    privacyPolicy: string;
    termsOfService: string;
    support: string;
    appVersion: string;
    offlineBanner: string;
  };
}

export const TRANSLATIONS: Record<Language, TranslationDictionary> = {
  en: {
    appName: 'PDFSmart India',
    tagline: 'Every PDF Solution in One Place.',
    privacyShort: 'Files are processed locally on your device whenever possible.',
    privacyBannerTitle: 'Private & Local Processing',
    privacyBannerBody:
      'Your documents stay on your device. PDFSmart India processes files directly inside your browser without uploading private files to external servers.',
    searchPlaceholder: 'Search PDF tools (Merge, OCR, Compress, Scan...)',
    quickActions: 'Quick Actions',
    allTools: 'PDF Tools',
    recentFiles: 'Recent Files',
    viewAll: 'View all',
    noRecentFiles: 'No recent files yet',
    noRecentFilesHint: 'Files you convert, merge, scan, or compress will appear here for quick download and sharing.',
    noToolsFound: 'No matching PDF tools',
    tryAnotherSearch: 'Try searching by tool name like Merge, Split, OCR, or Passport.',
    navHome: 'Home',
    navTools: 'Tools',
    navAi: 'AI',
    navFiles: 'Files',
    navSettings: 'Settings',
    greetingMorning: 'Good Morning',
    greetingAfternoon: 'Good Afternoon',
    greetingEvening: 'Good Evening',
    moreTools: 'Explore PDF Tools',
    aiAssistantTitle: 'AI Document Summary',
    aiAssistantDesc: 'Extract instant executive summaries, key facts, dates, amounts, and keywords from any PDF.',
    aiAssistantCta: 'Open AI Summary',
    summarizeWithAi: 'AI Summary',
    allFolders: 'All Files',
    onboarding: {
      kicker: 'Android-Ready PDF Toolkit',
      title: 'Smart, Private PDF Tools Built for India',
      subtitle: 'Scan, merge, compress, sign, extract Hindi & English text, and generate AI document summaries in one fast app.',
      feature1Title: '14 Local PDF Tools',
      feature1Desc: 'Convert, merge, split, compress, scan, and lock PDFs right on your device.',
      feature2Title: 'AI Document Summary',
      feature2Desc: 'Turn long agreements, bills, and study notes into clear summaries & reports.',
      feature3Title: 'Hindi & English Ready',
      feature3Desc: 'Full bilingual interface plus local Devanagari & English OCR support.',
      getStarted: 'Get Started',
      replayLabel: 'View Welcome Guide',
    },
    aiSummary: {
      title: 'AI Document Summary',
      subtitle: 'Preview your PDF and generate an executive summary, important facts, and keywords.',
      selectPdf: 'Select PDF to Summarize',
      orPasteText: 'Or paste document text directly',
      pastePlaceholder: 'Paste text from an agreement, invoice, notice, or study notes...',
      consentNote:
        'PDF pages are previewed and read locally in your browser. Tapping Generate Summary sends the extracted text over our secure server to Gemini AI.',
      generateBtn: 'Generate AI Summary',
      analyzing: 'Analyzing document with AI...',
      docPreview: 'Document Preview',
      summaryHeading: 'AI Summary',
      keyPointsHeading: 'Key Takeaways',
      importantInfoHeading: 'Important Information',
      keywordsHeading: 'Keywords',
      downloadReport: 'Download Report',
      saveToFolder: 'Save to Folder',
      chooseFolderTitle: 'Save Report to Local Folder',
      newFolderPlaceholder: 'New folder name...',
      createFolder: 'Add Folder',
      savedToFolder: 'Saved to folder',
      noTextLayer: 'This PDF looks like a scanned image without selectable text. Run local OCR below to extract text first.',
      runLocalOcr: 'Run Local OCR on PDF',
      wordsExtracted: 'words extracted',
      emptyFacts: 'No specific dates, IDs, or financial figures were highlighted in this document.',
    },
    aiChat: {
      tabLabel: 'AI Chat with PDF',
      summaryTabLabel: 'AI Summary',
      title: 'AI Chat with PDF',
      subtitle: 'Ask questions in English or Hindi and get accurate answers with page references directly from your uploaded PDF.',
      ctaLabel: 'Chat with PDF',
      selectPdf: 'Upload PDF to Start Chatting',
      addAnotherPdf: 'Add PDF',
      replacePdf: 'Replace PDF',
      removePdf: 'Remove',
      maxDocsHint: 'Supports up to 3 PDFs at once with separate document & page citations.',
      welcomeMessage: "Hi! I've read your document. What would you like to know?",
      inputPlaceholder: 'Ask anything about this PDF in English or Hindi...',
      send: 'Send',
      suggestedHeading: 'Suggested Questions',
      suggestedQuestions: [
        'Summarize this document.',
        'Explain this PDF in simple language.',
        'Find important dates.',
        'What are the important points?',
        'Translate this document into Hindi.',
        'Explain the terms and conditions.',
      ],
      followUpsHeading: 'Suggested follow-ups',
      extractedFactsHeading: 'Extracted Facts from PDF',
      aiExplanationHeading: 'AI Explanation',
      pageRefsHeading: 'Page References',
      clearChat: 'Clear Chat',
      newPdfChat: 'New PDF Chat',
      endSessionClear: 'End Session',
      copyAnswer: 'Copy Answer',
      typingStatus: 'Reading document pages and drafting answer...',
      extractingStatus: 'Reading PDF locally in your browser...',
      ocrRunningStatus: 'Running local OCR on scanned pages...',
      scannedDetectedTitle: 'Scanned or Image-Based PDF Detected',
      scannedDetectedBody:
        'Some or all pages do not contain selectable text. Run local on-device OCR (English / Hindi) so AI Chat can read them accurately.',
      ocrLangLabel: 'OCR Language',
      runOcrBtn: 'Run Local OCR',
      ocrDoneNote: 'Local OCR complete — text extracted for chat.',
      consentTitle: 'Privacy & Gemini AI Consent',
      consentBody:
        'Your PDF is previewed and read locally in your browser. When you send a question, only the extracted text of this uploaded PDF (never unrelated files) is sent over HTTPS to our server-side Gemini AI to generate your answer. Temporary document data is cleared when you end the session.',
      consentCheckbox: 'I understand and consent to send extracted text from the uploaded PDF to Gemini AI for this chat session.',
      consentRequiredAlert: 'Please check the consent box above before sending your first question.',
      privacySessionNote: 'Session-only memory: uploaded PDFs and chat text are not permanently saved.',
      passwordTitle: 'Password-Protected PDF',
      passwordDesc: 'Enter the document password to read this authorized PDF locally in your browser.',
      passwordPlaceholder: 'Enter PDF password',
      unlockAndRead: 'Open PDF',
      showPreview: 'Show PDF Preview',
      hidePreview: 'Hide Preview',
      pagesAnalyzedNote: 'Smart chunking active: analyzed the most relevant pages',
      notFoundFallback: 'This information was not found in the uploaded document.',
      sessionClearedNotice: 'Temporary PDF data and chat history cleared from memory.',
    },
    categories: {
      all: 'All',
      convert: 'Convert',
      organize: 'Organize',
      edit: 'Edit',
      scan: 'Scan',
      security: 'Security',
    },
    tools: {
      'image-to-pdf': {
        title: 'Image to PDF',
        shortDesc: 'Combine, rotate & crop photos into a PDF',
        hint: 'Select JPG, PNG, or WebP images, arrange order, rotate or crop, and generate a clean PDF.',
      },
      'pdf-to-images': {
        title: 'PDF to Images',
        shortDesc: 'Export PDF pages as JPG or PNG images',
        hint: 'Render every page of your PDF into high-resolution JPG or PNG images and download individually or as ZIP.',
      },
      'merge-pdf': {
        title: 'Merge PDF',
        shortDesc: 'Combine multiple PDFs in chosen order',
        hint: 'Add two or more PDFs, arrange their order, and merge them into a single document locally.',
      },
      'split-pdf': {
        title: 'Split PDF',
        shortDesc: 'Extract page ranges into separate PDFs',
        hint: 'Split by custom page ranges (e.g. 1-3, 5, 7-9), every N pages, or into individual pages.',
      },
      'compress-pdf': {
        title: 'Compress PDF',
        shortDesc: 'Reduce file size with honest size metrics',
        hint: 'Choose a quality preset and see exact before/after file sizes. We never claim compression if size does not drop.',
      },
      'document-scanner': {
        title: 'Document Scanner',
        shortDesc: 'Camera scan, edge crop & B/W filters',
        hint: 'Capture from camera or gallery, adjust 4-corner perspective crop, enhance clarity, and save as PDF.',
      },
      ocr: {
        title: 'OCR Text Extract',
        shortDesc: 'Extract Hindi & English text from files',
        hint: 'Recognize printed text from images or PDF pages locally in English, Hindi (हिन्दी), or both.',
      },
      'organize-pdf': {
        title: 'Organize Pages',
        shortDesc: 'Reorder, rotate, duplicate or delete pages',
        hint: 'Visually arrange every PDF page, rotate orientation, remove unwanted pages, and save.',
      },
      'annotate-pdf': {
        title: 'Text & Annotate',
        shortDesc: 'Add text boxes, highlights & freehand ink',
        hint: 'Place text notes, highlight passages, or draw directly on PDF pages and save permanently.',
      },
      watermark: {
        title: 'Add Watermark',
        shortDesc: 'Stamp text or logo watermarks on pages',
        hint: 'Protect documents with custom text or image watermarks with opacity, angle, and layout controls.',
      },
      signature: {
        title: 'Sign PDF',
        shortDesc: 'Draw, save & place signatures on PDFs',
        hint: 'Draw, type, or upload your signature, save it locally for reuse, and place it precisely on any page.',
      },
      'protect-pdf': {
        title: 'Protect PDF',
        shortDesc: 'Lock PDF with real password encryption',
        hint: 'Encrypt your PDF locally with an open password and permission restrictions.',
      },
      'unlock-pdf': {
        title: 'Unlock PDF',
        shortDesc: 'Remove password from authorized PDFs',
        hint: 'Unlock password-protected PDFs that you own or are authorized to access by providing the current password.',
      },
      'passport-photo': {
        title: 'Passport Photo',
        shortDesc: 'India Passport, PAN & Visa photo sheets',
        hint: 'Create standard Indian Passport (35×45 mm), PAN (25×35 mm), or custom printable photo sheets.',
      },
      'id-card': {
        title: 'ID Card (A4)',
        shortDesc: 'Front & Back ID on 1 printable A4 page',
        hint: 'Combine Aadhaar, PAN, Voter ID, or Driving Licence front and back photos at actual size on one A4 PDF page.',
      },
      'redact-pdf': {
        title: 'Redact / Mask PDF',
        shortDesc: 'Permanently hide sensitive numbers & data',
        hint: 'Draw permanent black or white masks over Aadhaar digits, phone numbers, or bank details before sharing.',
      },
    },
    back: 'Back',
    selectFile: 'Select File',
    selectFiles: 'Select Files',
    selectPdf: 'Select PDF File',
    selectPdfs: 'Select PDF Files',
    selectImages: 'Select Images',
    captureCamera: 'Use Camera',
    dropOrTap: 'Tap to browse or drag files here',
    addMore: 'Add More',
    clearAll: 'Clear All',
    remove: 'Remove',
    cancel: 'Cancel',
    close: 'Close',
    download: 'Download',
    downloadAllZip: 'Download ZIP',
    share: 'Share',
    copyText: 'Copy Text',
    copied: 'Copied',
    reset: 'Reset',
    processAnother: 'Process Another',
    processing: 'Processing locally...',
    completed: 'Ready to Download',
    pages: 'pages',
    page: 'Page',
    originalSize: 'Original',
    outputSize: 'Output',
    savedPercent: 'Reduced by',
    noReduction: 'No size reduction',
    rotateLeft: 'Rotate Left',
    rotateRight: 'Rotate Right',
    moveUp: 'Move Up',
    moveDown: 'Move Down',
    delete: 'Delete',
    apply: 'Apply',
    save: 'Save',
    preview: 'Preview',
    undo: 'Undo',
    errEmptyFile: 'Selected file is empty (0 bytes).',
    errFileTooLarge: 'File exceeds the 100 MB browser processing limit. Please choose a smaller file.',
    errInvalidPdf: 'Invalid file format. Please select a valid PDF document.',
    errInvalidImage: 'Unsupported image format. Please choose JPG, PNG, WebP, or BMP.',
    errReadFailed: 'Could not read the selected file. Please try again.',
    errEncryptedPdf: 'This PDF is password-protected. Use the Unlock PDF tool first if you have authorization.',
    errWrongPassword: 'Incorrect password. Please verify the password and try again.',
    errCorruptedPdf: 'This PDF appears corrupted or uses an unsupported structure.',
    errCancelled: 'Operation was cancelled.',
    errGeneric: 'An error occurred while processing your file.',
    warnLargeFile: 'Large file detected (>25 MB). Processing locally on mobile may take extra time and memory.',
    img2pdf: {
      pageSize: 'Page Size',
      fitImage: 'Fit to Image',
      margin: 'Page Margin',
      noMargin: 'None',
      smallMargin: 'Small',
      mediumMargin: 'Medium',
      crop: 'Crop',
      cropTop: 'Top %',
      cropBottom: 'Bottom %',
      cropLeft: 'Left %',
      cropRight: 'Right %',
      resetCrop: 'Reset Crop',
      generatePdf: 'Create PDF',
    },
    pdf2img: {
      format: 'Image Format',
      resolution: 'Render Quality',
      standard: 'Standard (1x)',
      high: 'High (2x)',
      ultra: 'Print (3x)',
      convertPages: 'Convert to Images',
      renderedImages: 'Rendered Pages',
      pageRangeOptional: 'Page Range (Optional)',
      allPagesPlaceholder: 'Leave empty for all pages, or e.g. 1-3, 5',
    },
    merge: {
      needTwoFiles: 'Add at least 2 PDF files to merge.',
      mergeNow: 'Merge PDFs',
      totalPages: 'Total pages',
      orderHint: 'Files will be combined from top to bottom. Use arrows to reorder.',
    },
    split: {
      modeRanges: 'Custom Ranges',
      modeEveryN: 'Every N Pages',
      modeAllSingle: 'Every Page Separate',
      rangeLabel: 'Page Ranges',
      rangePlaceholder: 'e.g. 1-3, 5, 7-9',
      rangeHelp: 'Each comma-separated entry becomes a separate PDF file.',
      everyNLabel: 'Pages per split PDF',
      splitNow: 'Split PDF',
      invalidRange: 'Invalid page range. Check page numbers against document length.',
    },
    compress: {
      presetLossless: 'Lossless Structure',
      presetLosslessDesc: 'Optimizes PDF object streams without changing image quality.',
      presetBalanced: 'Balanced (Recommended)',
      presetBalancedDesc: 'Re-encodes pages at crisp readable quality (120 DPI) for clear savings.',
      presetMaximum: 'Maximum Compression',
      presetMaximumDesc: 'Compact 96 DPI output for sharing over WhatsApp or email.',
      compressNow: 'Compress PDF',
      noReductionTitle: 'File Could Not Be Compressed Further',
      noReductionDesc:
        'The output was not smaller than the original file. Your PDF is already well optimized for this preset. Try a stronger preset or keep your original file.',
      downloadOriginal: 'Keep Original File',
    },
    scanner: {
      openCamera: 'Start Camera',
      stopCamera: 'Stop Camera',
      capturePhoto: 'Capture Page',
      importGallery: 'Import Photo',
      autoDetect: 'Auto-Detect Edges',
      applyPerspective: 'Warp & Enhance',
      filterOriginal: 'Original',
      filterColor: 'Magic Color',
      filterGrayscale: 'Grayscale',
      filterBw: 'B&W Crisp',
      dragCornersHint: 'Drag the 4 corner handles to align with document edges.',
      scannedPages: 'Scanned Pages',
      exportPdf: 'Save Scan as PDF',
      cameraDenied: 'Camera access was unavailable or denied. Use Import Photo to pick or capture via system camera.',
      addCurrentPage: 'Add Page to Scan',
    },
    ocr: {
      selectInput: 'Select Image or PDF',
      languageLabel: 'Recognition Language',
      langEng: 'English',
      langHin: 'Hindi (हिन्दी)',
      langBoth: 'English + Hindi',
      startOcr: 'Extract Text',
      extractedText: 'Extracted Text',
      downloadTxt: 'Download .TXT',
      firstLoadNote: 'First run downloads language training data (~4–15 MB) to your browser cache for offline OCR.',
      pageRangeLabel: 'PDF Page Range (Optional)',
      emptyResult: 'No readable text was detected. Try a clearer image or switch OCR language.',
    },
    organize: {
      instructions: 'Reorder, rotate, duplicate, or remove pages, then export your updated PDF.',
      duplicate: 'Duplicate',
      restoreAll: 'Reset Order',
      savePdf: 'Export Organized PDF',
      keepOnePage: 'Keep at least 1 page in the document.',
    },
    annotate: {
      toolText: 'Add Text',
      toolHighlight: 'Highlight',
      toolDraw: 'Draw',
      toolSelect: 'Pan / View',
      textInputPlaceholder: 'Type annotation text...',
      addTextOnPage: 'Tap page to place text',
      color: 'Color',
      size: 'Size',
      clearPage: 'Clear Page',
      exportAnnotated: 'Save Annotated PDF',
      tapToPlaceHint: 'Enter text below, then tap anywhere on the page to place it.',
      dragToHighlightHint: 'Drag across text on the page to add a translucent highlight.',
      drawHint: 'Draw directly on the page with your finger or mouse.',
    },
    watermark: {
      modeText: 'Text Watermark',
      modeImage: 'Image / Logo',
      watermarkText: 'Watermark Text',
      uploadLogo: 'Select Watermark Image (PNG/JPG)',
      opacity: 'Opacity',
      fontSize: 'Font Size',
      rotation: 'Angle',
      position: 'Placement',
      posCenter: 'Center Diagonal',
      posTiled: 'Tiled Grid',
      posTopRight: 'Top Right',
      posBottomRight: 'Bottom Right',
      applyWatermark: 'Apply Watermark',
    },
    signature: {
      tabDraw: 'Draw',
      tabType: 'Type',
      tabUpload: 'Upload',
      savedSignatures: 'Saved Signatures',
      saveSignature: 'Save for Reuse',
      signatureName: 'Signature label',
      typePlaceholder: 'Type your name',
      clearPad: 'Clear Pad',
      useSignature: 'Use on PDF',
      placeHint: 'Tap or drag on the PDF page preview to position your signature.',
      scaleLabel: 'Signature Size',
      targetPage: 'Target Page',
      applySignature: 'Sign & Save PDF',
      noSavedYet: 'No saved signatures yet.',
    },
    protect: {
      userPassword: 'Document Open Password',
      confirmPassword: 'Confirm Password',
      passwordPlaceholder: 'Enter a strong password',
      allowPrint: 'Allow Printing',
      allowCopy: 'Allow Copying Text',
      protectNow: 'Encrypt & Protect PDF',
      passwordMismatch: 'Passwords do not match.',
      passwordTooShort: 'Password must be at least 4 characters.',
      localEncryptNote:
        'Encryption runs 100% locally in your browser. Remember your password—PDFSmart India cannot recover lost passwords.',
      strengthWeak: 'Weak',
      strengthMedium: 'Fair',
      strengthStrong: 'Strong',
    },
    unlock: {
      authCheckbox: 'I confirm that I own this document or have explicit authorization to unlock it.',
      passwordLabel: 'Document Password',
      passwordPlaceholder: 'Enter the PDF password',
      unlockNow: 'Unlock PDF',
      alreadyUnlocked: 'This PDF is not password-protected—no unlocking needed.',
      authRequired: 'Please confirm authorization before unlocking.',
      passwordRequiredNote: 'Enter the current password to generate an unlocked copy locally on your device.',
    },
    passport: {
      selectPhoto: 'Select Portrait Photo',
      presetIndiaPassport: 'India Passport / Visa (35×45 mm)',
      presetPanCard: 'PAN Card (25×35 mm)',
      presetAadhaarStamp: 'Stamp Size (20×25 mm)',
      presetUsPassport: 'US Passport (51×51 mm)',
      presetCustom: 'Custom (mm)',
      widthMm: 'Width (mm)',
      heightMm: 'Height (mm)',
      backgroundLabel: 'Background Backdrop',
      bgOriginal: 'Original',
      bgWhite: 'Pure White',
      bgLightBlue: 'Light Blue',
      bgOffWhite: 'Off-White',
      bgTolerance: 'Edge Match Sensitivity',
      zoom: 'Photo Zoom',
      sheetSize: 'Print Sheet',
      copies: 'Photos on Sheet',
      cutGuides: 'Show Cut Lines',
      downloadPdfSheet: 'Download Print PDF',
      downloadJpgSheet: 'Download Sheet JPG',
      downloadSinglePhoto: 'Download Single JPG',
    },
    settings: {
      title: 'Settings',
      appearance: 'Language & Appearance',
      language: 'App Language',
      theme: 'Theme',
      themeLight: 'Light',
      themeDark: 'Dark',
      themeSystem: 'System',
      installSection: 'Install & Android Packaging',
      installApp: 'Install App (PWA)',
      installedLabel: 'Installed as App',
      installIos: 'How to Install on iOS',
      pwaVsApkTitle: 'Web App (PWA) vs Native Android APK',
      pwaVsApkBody:
        'You are running the installable Progressive Web App (PWA). A PWA installs to your Android home screen and works offline, but it is not a native Play Store APK. This codebase is structured cleanly for Capacitor packaging into a signed Android APK/AAB with native camera, AdMob, and Google Play Billing.',
      plansSection: 'Plan & Monetization',
      currentPlan: 'Current Plan',
      freeTier: 'Free Tier',
      premiumTier: 'PDFSmart Premium',
      freeFeatures: [
        'All 16 core PDF tools processed locally',
        'Hindi & English interface + OCR',
        'No ads currently active (AdMob disabled until SDK & consent)',
      ],
      premiumFeatures: [
        'Planned for Android Play Store release:',
        'Unlimited multi-file batch queues',
        'Advanced high-DPI compression profiles',
        'Guaranteed ad-free experience via Google Play Billing',
      ],
      upgradeCta: 'View Google Play Billing Status',
      restorePurchases: 'Restore Purchases',
      adsDisabledNote: 'Advertisements are disabled until a valid AdMob SDK and user consent flow are integrated.',
      storageSection: 'Privacy & Local Storage',
      clearHistory: 'Clear Recent Files History',
      clearHistoryConfirm: 'All locally saved recent files and thumbnails will be removed from this browser.',
      historyCleared: 'Local recent file history cleared.',
      legalSection: 'Information & Support',
      privacyPolicy: 'Privacy Policy',
      termsOfService: 'Terms of Service',
      support: 'Support & Feedback',
      appVersion: 'App Version',
      offlineBanner: 'Offline mode — local PDF tools work on your device; AI features need internet.',
    },
  },
  hi: {
    appName: 'PDFSmart India',
    tagline: 'हर PDF समाधान एक ही जगह।',
    privacyShort: 'जहाँ तक संभव हो, आपकी फ़ाइलें सीधे आपके डिवाइस पर प्रोसेस होती हैं।',
    privacyBannerTitle: 'निजी और स्थानीय प्रोसेसिंग',
    privacyBannerBody:
      'आपके दस्तावेज़ आपके डिवाइस पर ही रहते हैं। PDFSmart India फ़ाइलों को किसी बाहरी सर्वर पर अपलोड किए बिना सीधे ब्राउज़र में प्रोसेस करता है।',
    searchPlaceholder: 'PDF टूल खोजें (मर्ज, OCR, कंप्रेस, स्कैन...)',
    quickActions: 'त्वरित कार्य',
    allTools: 'सभी PDF टूल',
    recentFiles: 'हाल की फ़ाइलें',
    viewAll: 'सभी देखें',
    noRecentFiles: 'अभी कोई हाल की फ़ाइल नहीं है',
    noRecentFilesHint: 'आपके द्वारा कन्वर्ट, मर्ज, स्कैन या कंप्रेस की गई फ़ाइलें यहाँ तुरंत डाउनलोड और शेयर करने के लिए दिखेंगी।',
    noToolsFound: 'कोई मिलता-जुलता PDF टूल नहीं मिला',
    tryAnotherSearch: 'मर्ज, स्प्लिट, OCR, या पासपोर्ट जैसे नाम से खोजें।',
    navHome: 'होम',
    navTools: 'टूल',
    navAi: 'AI',
    navFiles: 'फ़ाइलें',
    navSettings: 'सेटिंग्स',
    greetingMorning: 'सुप्रभात',
    greetingAfternoon: 'नमस्ते',
    greetingEvening: 'शुभ संध्या',
    moreTools: 'सभी PDF टूल देखें',
    aiAssistantTitle: 'AI डॉक्यूमेंट सारांश',
    aiAssistantDesc: 'किसी भी PDF से तुरंत सारांश, मुख्य बिंदु, ज़रूरी जानकारी और कीवर्ड निकालें।',
    aiAssistantCta: 'AI सारांश खोलें',
    summarizeWithAi: 'AI सारांश',
    allFolders: 'सभी फ़ाइलें',
    onboarding: {
      kicker: 'Android के लिए स्मार्ट PDF टूलकिट',
      title: 'भारत के लिए तेज़ और निजी PDF समाधान',
      subtitle: 'स्कैन, मर्ज, कंप्रेस, हस्ताक्षर, हिंदी-अंग्रेज़ी OCR और AI डॉक्यूमेंट सारांश — सब कुछ एक ही ऐप में।',
      feature1Title: '16 स्थानीय PDF टूल',
      feature1Desc: 'कन्वर्ट, मर्ज, स्प्लिट, कंप्रेस, स्कैन और पासवर्ड सुरक्षा सीधे आपके डिवाइस पर।',
      feature2Title: 'AI डॉक्यूमेंट सारांश',
      feature2Desc: 'लंबे दस्तावेज़, बिल और नोट्स से तुरंत साफ़ सारांश व रिपोर्ट पाएँ।',
      feature3Title: 'हिंदी और अंग्रेज़ी सपोर्ट',
      feature3Desc: 'पूरा द्विभाषी इंटरफ़ेस और स्थानीय देवनागरी व अंग्रेज़ी OCR सुविधा।',
      getStarted: 'शुरू करें',
      replayLabel: 'वेलकम गाइड देखें',
    },
    aiSummary: {
      title: 'AI डॉक्यूमेंट सारांश',
      subtitle: 'अपना PDF प्रीव्यू करें और तुरंत AI सारांश, महत्वपूर्ण जानकारी व कीवर्ड प्राप्त करें।',
      selectPdf: 'सारांश के लिए PDF चुनें',
      orPasteText: 'या सीधे दस्तावेज़ का टेक्स्ट पेस्ट करें',
      pastePlaceholder: 'अनुबंध, बिल, नोटिस या नोट्स का टेक्स्ट यहाँ पेस्ट करें...',
      consentNote:
        'PDF पेज और टेक्स्ट पहले आपके ब्राउज़र में स्थानीय रूप से पढ़े जाते हैं। सारांश बटन दबाने पर केवल निकाला गया टेक्स्ट सुरक्षित सर्वर से Gemini AI को भेजा जाता है।',
      generateBtn: 'AI सारांश बनाएँ',
      analyzing: 'AI दस्तावेज़ का विश्लेषण कर रहा है...',
      docPreview: 'दस्तावेज़ प्रीव्यू',
      summaryHeading: 'AI सारांश',
      keyPointsHeading: 'मुख्य बिंदु',
      importantInfoHeading: 'महत्वपूर्ण जानकारी',
      keywordsHeading: 'कीवर्ड',
      downloadReport: 'रिपोर्ट डाउनलोड करें',
      saveToFolder: 'फ़ोल्डर में सेव करें',
      chooseFolderTitle: 'स्थानीय फ़ोल्डर में रिपोर्ट सेव करें',
      newFolderPlaceholder: 'नए फ़ोल्डर का नाम...',
      createFolder: 'फ़ोल्डर जोड़ें',
      savedToFolder: 'फ़ोल्डर में सेव हो गया',
      noTextLayer: 'यह PDF स्कैन की गई इमेज प्रतीत होती है। पहले नीचे स्थानीय OCR चलाकर टेक्स्ट निकालें।',
      runLocalOcr: 'PDF पर स्थानीय OCR चलाएँ',
      wordsExtracted: 'शब्द निकाले गए',
      emptyFacts: 'इस दस्तावेज़ में कोई विशेष तारीख, राशि या संदर्भ संख्या नहीं मिली।',
    },
    aiChat: {
      tabLabel: 'AI चैट (PDF)',
      summaryTabLabel: 'AI सारांश',
      title: 'PDF के साथ AI चैट',
      subtitle: 'अपलोड किए गए PDF से हिंदी या अंग्रेज़ी में प्रश्न पूछें और पेज संदर्भ सहित सटीक उत्तर पाएँ।',
      ctaLabel: 'PDF से चैट करें',
      selectPdf: 'चैट शुरू करने के लिए PDF चुनें',
      addAnotherPdf: 'PDF जोड़ें',
      replacePdf: 'PDF बदलें',
      removePdf: 'हटाएँ',
      maxDocsHint: 'एक साथ अधिकतम 3 PDF सपोर्ट — प्रत्येक दस्तावेज़ और पेज का अलग संदर्भ।',
      welcomeMessage: 'नमस्ते! मैंने आपका दस्तावेज़ पढ़ लिया है। आप इसके बारे में क्या जानना चाहते हैं?',
      inputPlaceholder: 'इस PDF के बारे में हिंदी या अंग्रेज़ी में कुछ भी पूछें...',
      send: 'भेजें',
      suggestedHeading: 'सुझाए गए प्रश्न',
      suggestedQuestions: [
        'इस दस्तावेज़ का सारांश बताएँ।',
        'इस PDF को सरल भाषा में समझाएँ।',
        'महत्वपूर्ण तारीखें खोजें।',
        'इस दस्तावेज़ के मुख्य बिंदु क्या हैं?',
        'इस दस्तावेज़ का हिंदी में अनुवाद करें।',
        'नियम और शर्तें (Terms & Conditions) समझाएँ।',
      ],
      followUpsHeading: 'आगे पूछे जाने वाले प्रश्न',
      extractedFactsHeading: 'PDF से निकाले गए तथ्य',
      aiExplanationHeading: 'AI स्पष्टीकरण',
      pageRefsHeading: 'पेज संदर्भ',
      clearChat: 'चैट साफ़ करें',
      newPdfChat: 'नई PDF चैट',
      endSessionClear: 'सत्र समाप्त करें',
      copyAnswer: 'उत्तर कॉपी करें',
      typingStatus: 'दस्तावेज़ के पेज पढ़कर सटीक उत्तर तैयार हो रहा है...',
      extractingStatus: 'ब्राउज़र में स्थानीय रूप से PDF पढ़ा जा रहा है...',
      ocrRunningStatus: 'स्कैन किए गए पेजों पर स्थानीय OCR चल रहा है...',
      scannedDetectedTitle: 'स्कैन किया गया या इमेज PDF मिला',
      scannedDetectedBody:
        'इस PDF के कुछ या सभी पेजों में चुनने योग्य टेक्स्ट नहीं है। सटीक उत्तर के लिए पहले डिवाइस पर स्थानीय OCR (हिंदी / अंग्रेज़ी) चलाएँ।',
      ocrLangLabel: 'OCR भाषा',
      runOcrBtn: 'स्थानीय OCR चलाएँ',
      ocrDoneNote: 'स्थानीय OCR पूरा हुआ — चैट के लिए टेक्स्ट तैयार है।',
      consentTitle: 'गोपनीयता और Gemini AI सहमति',
      consentBody:
        'आपका PDF पहले आपके ब्राउज़र में स्थानीय रूप से पढ़ा और प्रीव्यू किया जाता है। प्रश्न भेजने पर केवल इसी अपलोड किए गए PDF का निकाला गया टेक्स्ट (कोई अन्य फ़ाइल नहीं) सुरक्षित HTTPS के ज़रिये सर्वर-साइड Gemini AI को भेजा जाता है। सत्र समाप्त करने पर सभी अस्थायी डेटा मिट जाता है।',
      consentCheckbox: 'मैं समझता/समझती हूँ और इस चैट सत्र के लिए अपलोड किए गए PDF का निकाला गया टेक्स्ट Gemini AI को भेजने की सहमति देता/देती हूँ।',
      consentRequiredAlert: 'पहला प्रश्न भेजने से पहले कृपया ऊपर दी गई सहमति चुनें।',
      privacySessionNote: 'केवल इस सत्र के लिए: अपलोड PDF और चैट स्थायी रूप से सेव नहीं किए जाते।',
      passwordTitle: 'पासवर्ड से सुरक्षित PDF',
      passwordDesc: 'इस अधिकृत PDF को ब्राउज़र में स्थानीय रूप से पढ़ने के लिए पासवर्ड दर्ज करें।',
      passwordPlaceholder: 'PDF पासवर्ड दर्ज करें',
      unlockAndRead: 'PDF खोलें',
      showPreview: 'PDF प्रीव्यू दिखाएँ',
      hidePreview: 'प्रीव्यू छुपाएँ',
      pagesAnalyzedNote: 'स्मार्ट चंकिंग सक्रिय: सबसे प्रासंगिक पेजों का विश्लेषण किया गया',
      notFoundFallback: 'यह जानकारी अपलोड किए गए दस्तावेज़ में नहीं मिली।',
      sessionClearedNotice: 'अस्थायी PDF डेटा और चैट इतिहास मेमोरी से साफ़ कर दिया गया।',
    },
    categories: {
      all: 'सभी',
      convert: 'कन्वर्ट',
      organize: 'व्यवस्थित करें',
      edit: 'एडिट',
      scan: 'स्कैन',
      security: 'सुरक्षा',
    },
    tools: {
      'image-to-pdf': {
        title: 'इमेज से PDF',
        shortDesc: 'फ़ोटो जोड़ें, घुमाएँ और क्रॉप कर PDF बनाएँ',
        hint: 'JPG, PNG या WebP फ़ोटो चुनें, क्रम बदलें, रोटेट या क्रॉप करें और साफ़ PDF बनाएँ।',
      },
      'pdf-to-images': {
        title: 'PDF से इमेज',
        shortDesc: 'PDF पेजों को JPG या PNG में बदलें',
        hint: 'PDF के हर पेज को उच्च गुणवत्ता वाली JPG या PNG इमेज में बदलें और अलग-अलग या ZIP में डाउनलोड करें।',
      },
      'merge-pdf': {
        title: 'PDF मर्ज करें',
        shortDesc: 'कई PDF फ़ाइलों को क्रम में जोड़ें',
        hint: 'दो या अधिक PDF फ़ाइलें चुनें, क्रम तय करें और उन्हें एक ही PDF में जोड़ें।',
      },
      'split-pdf': {
        title: 'PDF स्प्लिट करें',
        shortDesc: 'चुने हुए पेजों को अलग PDF में निकालें',
        hint: 'पेज रेंज (जैसे 1-3, 5, 7-9), हर N पेज या हर पेज को अलग PDF के रूप में निकालें।',
      },
      'compress-pdf': {
        title: 'PDF कंप्रेस करें',
        shortDesc: 'सही पहले/बाद के साइज़ के साथ फ़ाइल छोटी करें',
        hint: 'क्वालिटी चुनें और असली पहले/बाद का साइज़ देखें। अगर साइज़ कम न हो तो हम झूठा दावा नहीं करते।',
      },
      'document-scanner': {
        title: 'डॉक्यूमेंट स्कैनर',
        shortDesc: 'कैमरा स्कैन, एज क्रॉप और B&W फ़िल्टर',
        hint: 'कैमरा या गैलरी से दस्तावेज़ लें, चारों कोने सेट करें, साफ़ फ़िल्टर लगाएँ और PDF बनाएँ।',
      },
      ocr: {
        title: 'OCR टेक्स्ट निकालें',
        shortDesc: 'इमेज व PDF से हिंदी और अंग्रेज़ी टेक्स्ट निकालें',
        hint: 'इमेज या PDF पेजों से अंग्रेज़ी, हिंदी या दोनों भाषाओं में टेक्स्ट स्थानीय रूप से निकालें।',
      },
      'organize-pdf': {
        title: 'पेज व्यवस्थित करें',
        shortDesc: 'पेज क्रम बदलें, घुमाएँ या हटाएँ',
        hint: 'PDF के सभी पेज देखें, क्रम बदलें, रोटेट करें, डुप्लीकेट या डिलीट करें और सेव करें।',
      },
      'annotate-pdf': {
        title: 'टेक्स्ट और एनोटेशन',
        shortDesc: 'टेक्स्ट बॉक्स, हाइलाइट और ड्रॉइंग जोड़ें',
        hint: 'PDF पेजों पर टेक्स्ट लिखें, हाइलाइट करें या सीधे ड्रॉ करें और स्थायी रूप से सेव करें।',
      },
      watermark: {
        title: 'वॉटरमार्क जोड़ें',
        shortDesc: 'पेजों पर टेक्स्ट या लोगो वॉटरमार्क लगाएँ',
        hint: 'पारदर्शिता, कोण और स्थान चुनकर दस्तावेज़ों पर टेक्स्ट या इमेज वॉटरमार्क लगाएँ।',
      },
      signature: {
        title: 'PDF हस्ताक्षर',
        shortDesc: 'हस्ताक्षर बनाएँ, सेव करें और PDF पर लगाएँ',
        hint: 'हस्ताक्षर ड्रॉ करें, टाइप करें या अपलोड करें, भविष्य के लिए सेव करें और किसी भी पेज पर लगाएँ।',
      },
      'protect-pdf': {
        title: 'PDF सुरक्षित करें',
        shortDesc: 'असली पासवर्ड एन्क्रिप्शन से PDF लॉक करें',
        hint: 'ओपन पासवर्ड और प्रिंट/कॉपी अनुमतियों के साथ अपने PDF को स्थानीय रूप से लॉक करें।',
      },
      'unlock-pdf': {
        title: 'PDF अनलॉक करें',
        shortDesc: 'अधिकृत PDF से पासवर्ड हटाएँ',
        hint: 'केवल उन्हीं PDF से पासवर्ड हटाएँ जिनके आप मालिक हैं या जिनके लिए आपके पास अनुमति और सही पासवर्ड है।',
      },
      'passport-photo': {
        title: 'पासपोर्ट फ़ोटो',
        shortDesc: 'भारत पासपोर्ट, पैन और वीज़ा फ़ोटो शीट',
        hint: 'भारतीय पासपोर्ट (35×45 मिमी), पैन कार्ड (25×35 मिमी) या कस्टम प्रिंट शीट तुरंत बनाएँ।',
      },
      'id-card': {
        title: 'ID कार्ड (A4)',
        shortDesc: 'आगे + पीछे एक ही प्रिंट करने योग्य A4 पेज पर',
        hint: 'आधार, पैन, वोटर ID या ड्राइविंग लाइसेंस की आगे-पीछे की फोटो असली साइज़ में एक A4 PDF पेज पर बनाएँ।',
      },
      'redact-pdf': {
        title: 'मास्क / रेडैक्ट PDF',
        shortDesc: 'संवेदनशील नंबर व डेटा स्थायी रूप से छुपाएँ',
        hint: 'शेयर करने से पहले आधार के पहले 8 अंक, मोबाइल नंबर या बैंक विवरण पर स्थायी काला/सफ़ेद मास्क लगाएँ।',
      },
    },
    back: 'वापस',
    selectFile: 'फ़ाइल चुनें',
    selectFiles: 'फ़ाइलें चुनें',
    selectPdf: 'PDF फ़ाइल चुनें',
    selectPdfs: 'PDF फ़ाइलें चुनें',
    selectImages: 'इमेज चुनें',
    captureCamera: 'कैमरा उपयोग करें',
    dropOrTap: 'फ़ाइल चुनने के लिए टैप करें या यहाँ खींचें',
    addMore: 'और जोड़ें',
    clearAll: 'सभी हटाएँ',
    remove: 'हटाएँ',
    cancel: 'रद्द करें',
    close: 'बंद करें',
    download: 'डाउनलोड',
    downloadAllZip: 'ZIP डाउनलोड करें',
    share: 'शेयर करें',
    copyText: 'टेक्स्ट कॉपी करें',
    copied: 'कॉपी हो गया',
    reset: 'रीसेट',
    processAnother: 'दूसरी फ़ाइल प्रोसेस करें',
    processing: 'डिवाइस पर प्रोसेस हो रहा है...',
    completed: 'डाउनलोड के लिए तैयार',
    pages: 'पेज',
    page: 'पेज',
    originalSize: 'मूल साइज़',
    outputSize: 'नया साइज़',
    savedPercent: 'बचत',
    noReduction: 'साइज़ कम नहीं हुआ',
    rotateLeft: 'बाएँ घुमाएँ',
    rotateRight: 'दाएँ घुमाएँ',
    moveUp: 'ऊपर करें',
    moveDown: 'नीचे करें',
    delete: 'हटाएँ',
    apply: 'लागू करें',
    save: 'सेव करें',
    preview: 'प्रीव्यू',
    undo: 'पूर्ववत करें',
    errEmptyFile: 'चुनी गई फ़ाइल खाली है (0 बाइट्स)।',
    errFileTooLarge: 'फ़ाइल 100 MB ब्राउज़र सीमा से बड़ी है। कृपया छोटी फ़ाइल चुनें।',
    errInvalidPdf: 'अमान्य फ़ाइल फ़ॉर्मेट। कृपया सही PDF दस्तावेज़ चुनें।',
    errInvalidImage: 'असमर्थित इमेज फ़ॉर्मेट। कृपया JPG, PNG, WebP या BMP चुनें।',
    errReadFailed: 'फ़ाइल पढ़ी नहीं जा सकी। कृपया फिर से प्रयास करें।',
    errEncryptedPdf: 'यह PDF पासवर्ड से सुरक्षित है। यदि आपके पास अनुमति है तो पहले PDF अनलॉक टूल का उपयोग करें।',
    errWrongPassword: 'गलत पासवर्ड। कृपया सही पासवर्ड जाँचें और फिर प्रयास करें।',
    errCorruptedPdf: 'यह PDF क्षतिग्रस्त (corrupted) या असमर्थित प्रतीत होता है।',
    errCancelled: 'प्रक्रिया रद्द कर दी गई।',
    errGeneric: 'फ़ाइल प्रोसेस करते समय एक त्रुटि हुई।',
    warnLargeFile: 'बड़ी फ़ाइल (>25 MB) मिली। मोबाइल पर स्थानीय प्रोसेसिंग में थोड़ा अधिक समय लग सकता है।',
    img2pdf: {
      pageSize: 'पेज साइज़',
      fitImage: 'इमेज के अनुसार',
      margin: 'पेज मार्जिन',
      noMargin: 'कोई नहीं',
      smallMargin: 'कम',
      mediumMargin: 'मध्यम',
      crop: 'क्रॉप',
      cropTop: 'ऊपर %',
      cropBottom: 'नीचे %',
      cropLeft: 'बाएँ %',
      cropRight: 'दाएँ %',
      resetCrop: 'क्रॉप रीसेट',
      generatePdf: 'PDF बनाएँ',
    },
    pdf2img: {
      format: 'इमेज फ़ॉर्मेट',
      resolution: 'रेंडर क्वालिटी',
      standard: 'सामान्य (1x)',
      high: 'उच्च (2x)',
      ultra: 'प्रिंट (3x)',
      convertPages: 'इमेज में बदलें',
      renderedImages: 'तैयार इमेज पेज',
      pageRangeOptional: 'पेज रेंज (वैकल्पिक)',
      allPagesPlaceholder: 'सभी पेजों के लिए खाली छोड़ें, या जैसे 1-3, 5',
    },
    merge: {
      needTwoFiles: 'मर्ज करने के लिए कम से कम 2 PDF फ़ाइलें जोड़ें।',
      mergeNow: 'PDF मर्ज करें',
      totalPages: 'कुल पेज',
      orderHint: 'फ़ाइलें ऊपर से नीचे के क्रम में जुड़ेंगी। क्रम बदलने के लिए तीर का उपयोग करें।',
    },
    split: {
      modeRanges: 'कस्टम पेज रेंज',
      modeEveryN: 'हर N पेज पर',
      modeAllSingle: 'हर पेज अलग PDF',
      rangeLabel: 'पेज रेंज',
      rangePlaceholder: 'जैसे 1-3, 5, 7-9',
      rangeHelp: 'कॉमा से अलग प्रत्येक रेंज की एक अलग PDF फ़ाइल बनेगी।',
      everyNLabel: 'प्रति फ़ाइल पेजों की संख्या',
      splitNow: 'PDF स्प्लिट करें',
      invalidRange: 'अमान्य पेज रेंज। कृपया दस्तावेज़ के कुल पेजों के अनुसार संख्या दर्ज करें।',
    },
    compress: {
      presetLossless: 'लॉसलेस संरचना',
      presetLosslessDesc: 'इमेज क्वालिटी बदले बिना PDF ऑब्जेक्ट स्ट्रीम को ऑप्टिमाइज़ करता है।',
      presetBalanced: 'संतुलित (अनुशंसित)',
      presetBalancedDesc: 'साफ़ पठनीय क्वालिटी (120 DPI) पर री-एन्कोड कर अच्छी बचत देता है।',
      presetMaximum: 'अधिकतम कंप्रेशन',
      presetMaximumDesc: 'व्हाट्सएप या ईमेल पर शेयर करने के लिए कॉम्पैक्ट 96 DPI आउटपुट।',
      compressNow: 'PDF कंप्रेस करें',
      noReductionTitle: 'फ़ाइल और छोटी नहीं हो सकी',
      noReductionDesc:
        'आउटपुट फ़ाइल मूल फ़ाइल से छोटी नहीं थी। यह PDF इस प्रीसेट के लिए पहले से ऑप्टिमाइज़ है। अधिक कंप्रेशन प्रीसेट आज़माएँ या मूल फ़ाइल रखें।',
      downloadOriginal: 'मूल फ़ाइल रखें',
    },
    scanner: {
      openCamera: 'कैमरा शुरू करें',
      stopCamera: 'कैमरा बंद करें',
      capturePhoto: 'पेज कैप्चर करें',
      importGallery: 'गैलरी से चुनें',
      autoDetect: 'ऑटो एज डिटेक्ट',
      applyPerspective: 'सीधा और साफ़ करें',
      filterOriginal: 'मूल',
      filterColor: 'मैजिक कलर',
      filterGrayscale: 'ग्रेस्केल',
      filterBw: 'साफ़ B&W',
      dragCornersHint: 'दस्तावेज़ के कोनों पर फिट करने के लिए चारों हैंडल खींचें।',
      scannedPages: 'स्कैन किए गए पेज',
      exportPdf: 'स्कैन को PDF में सेव करें',
      cameraDenied: 'कैमरा उपलब्ध नहीं है या अनुमति नहीं मिली। सिस्टम कैमरा या गैलरी के लिए "गैलरी से चुनें" दबाएँ।',
      addCurrentPage: 'स्कैन में पेज जोड़ें',
    },
    ocr: {
      selectInput: 'इमेज या PDF चुनें',
      languageLabel: 'पहचान भाषा',
      langEng: 'अंग्रेज़ी (English)',
      langHin: 'हिंदी (हिन्दी)',
      langBoth: 'अंग्रेज़ी + हिंदी',
      startOcr: 'टेक्स्ट निकालें',
      extractedText: 'निकाला गया टेक्स्ट',
      downloadTxt: '.TXT डाउनलोड करें',
      firstLoadNote: 'पहली बार चलाने पर ऑफ़लाइन OCR के लिए भाषा डेटा (~4–15 MB) ब्राउज़र कैश में डाउनलोड होता है।',
      pageRangeLabel: 'PDF पेज रेंज (वैकल्पिक)',
      emptyResult: 'कोई पठनीय टेक्स्ट नहीं मिला। स्पष्ट इमेज आज़माएँ या भाषा बदलें।',
    },
    organize: {
      instructions: 'पेजों का क्रम बदलें, घुमाएँ, डुप्लीकेट करें या हटाएँ, फिर नया PDF सेव करें।',
      duplicate: 'डुप्लीकेट',
      restoreAll: 'क्रम रीसेट करें',
      savePdf: 'व्यवस्थित PDF सेव करें',
      keepOnePage: 'दस्तावेज़ में कम से कम 1 पेज रहना चाहिए।',
    },
    annotate: {
      toolText: 'टेक्स्ट जोड़ें',
      toolHighlight: 'हाइलाइट',
      toolDraw: 'ड्रॉ करें',
      toolSelect: 'देखें',
      textInputPlaceholder: 'एनोटेशन टेक्स्ट लिखें...',
      addTextOnPage: 'टेक्स्ट रखने के लिए पेज पर टैप करें',
      color: 'रंग',
      size: 'साइज़',
      clearPage: 'पेज साफ़ करें',
      exportAnnotated: 'एनोटेटेड PDF सेव करें',
      tapToPlaceHint: 'नीचे टेक्स्ट लिखें और पेज पर जहाँ लगाना है वहाँ टैप करें।',
      dragToHighlightHint: 'हाइलाइट लगाने के लिए पेज पर उँगली या माउस से खींचें।',
      drawHint: 'पेज पर सीधे अपनी उँगली या माउस से ड्रॉ करें।',
    },
    watermark: {
      modeText: 'टेक्स्ट वॉटरमार्क',
      modeImage: 'इमेज / लोगो',
      watermarkText: 'वॉटरमार्क टेक्स्ट',
      uploadLogo: 'वॉटरमार्क इमेज चुनें (PNG/JPG)',
      opacity: 'पारदर्शिता',
      fontSize: 'फ़ॉन्ट साइज़',
      rotation: 'कोण',
      position: 'स्थान',
      posCenter: 'केंद्र तिरछा',
      posTiled: 'टाइल ग्रिड',
      posTopRight: 'ऊपर दाएँ',
      posBottomRight: 'नीचे दाएँ',
      applyWatermark: 'वॉटरमार्क लगाएँ',
    },
    signature: {
      tabDraw: 'ड्रॉ करें',
      tabType: 'टाइप करें',
      tabUpload: 'अपलोड करें',
      savedSignatures: 'सेव किए गए हस्ताक्षर',
      saveSignature: 'दोबारा उपयोग हेतु सेव करें',
      signatureName: 'हस्ताक्षर का नाम',
      typePlaceholder: 'अपना नाम लिखें',
      clearPad: 'पैड साफ़ करें',
      useSignature: 'PDF पर उपयोग करें',
      placeHint: 'हस्ताक्षर रखने के लिए PDF पेज प्रीव्यू पर टैप या ड्रैग करें।',
      scaleLabel: 'हस्ताक्षर का आकार',
      targetPage: 'लक्ष्य पेज',
      applySignature: 'हस्ताक्षर सहित PDF सेव करें',
      noSavedYet: 'अभी कोई हस्ताक्षर सेव नहीं है।',
    },
    protect: {
      userPassword: 'दस्तावेज़ खोलने का पासवर्ड',
      confirmPassword: 'पासवर्ड की पुष्टि करें',
      passwordPlaceholder: 'मज़बूत पासवर्ड दर्ज करें',
      allowPrint: 'प्रिंट करने की अनुमति दें',
      allowCopy: 'टेक्स्ट कॉपी की अनुमति दें',
      protectNow: 'PDF लॉक व सुरक्षित करें',
      passwordMismatch: 'दोनों पासवर्ड मेल नहीं खाते।',
      passwordTooShort: 'पासवर्ड कम से कम 4 अक्षरों का होना चाहिए।',
      localEncryptNote:
        'एन्क्रिप्शन 100% आपके ब्राउज़र में होता है। अपना पासवर्ड याद रखें—PDFSmart India खोए हुए पासवर्ड को रिकवर नहीं कर सकता।',
      strengthWeak: 'कमज़ोर',
      strengthMedium: 'ठीक',
      strengthStrong: 'मज़बूत',
    },
    unlock: {
      authCheckbox: 'मैं पुष्टि करता/करती हूँ कि यह दस्तावेज़ मेरा है या मुझे इसे अनलॉक करने की स्पष्ट अनुमति है।',
      passwordLabel: 'दस्तावेज़ का पासवर्ड',
      passwordPlaceholder: 'PDF पासवर्ड दर्ज करें',
      unlockNow: 'PDF अनलॉक करें',
      alreadyUnlocked: 'यह PDF पासवर्ड से लॉक नहीं है—अनलॉक करने की आवश्यकता नहीं है।',
      authRequired: 'अनलॉक करने से पहले कृपया अनुमति की पुष्टि करें।',
      passwordRequiredNote: 'अपने डिवाइस पर अनलॉक कॉपी बनाने के लिए वर्तमान पासवर्ड दर्ज करें।',
    },
    passport: {
      selectPhoto: 'पोर्ट्रेट फ़ोटो चुनें',
      presetIndiaPassport: 'भारतीय पासपोर्ट / वीज़ा (35×45 मिमी)',
      presetPanCard: 'पैन कार्ड (25×35 मिमी)',
      presetAadhaarStamp: 'स्टाम्प साइज़ (20×25 मिमी)',
      presetUsPassport: 'US पासपोर्ट (51×51 मिमी)',
      presetCustom: 'कस्टम (मिमी)',
      widthMm: 'चौड़ाई (मिमी)',
      heightMm: 'ऊँचाई (मिमी)',
      backgroundLabel: 'बैकग्राउंड रंग',
      bgOriginal: 'मूल',
      bgWhite: 'सफ़ेद',
      bgLightBlue: 'हल्का नीला',
      bgOffWhite: 'ऑफ़-व्हाइट',
      bgTolerance: 'बैकग्राउंड मिलान संवेदनशीलता',
      zoom: 'फ़ोटो ज़ूम',
      sheetSize: 'प्रिंट शीट',
      copies: 'शीट पर फ़ोटो संख्या',
      cutGuides: 'कटिंग लाइन दिखाएँ',
      downloadPdfSheet: 'प्रिंट PDF डाउनलोड करें',
      downloadJpgSheet: 'शीट JPG डाउनलोड करें',
      downloadSinglePhoto: 'एकल फ़ोटो JPG डाउनलोड करें',
    },
    settings: {
      title: 'सेटिंग्स',
      appearance: 'भाषा और थीम',
      language: 'ऐप की भाषा',
      theme: 'थीम',
      themeLight: 'लाइट',
      themeDark: 'डार्क',
      themeSystem: 'सिस्टम',
      installSection: 'इंस्टॉल और Android पैकेजिंग',
      installApp: 'ऐप इंस्टॉल करें (PWA)',
      installedLabel: 'ऐप के रूप में इंस्टॉल है',
      installIos: 'iOS पर कैसे इंस्टॉल करें',
      pwaVsApkTitle: 'वेब ऐप (PWA) बनाम नेटिव Android APK',
      pwaVsApkBody:
        'आप इंस्टॉल होने योग्य प्रोग्रेसिव वेब ऐप (PWA) चला रहे हैं। PWA आपके Android होम स्क्रीन पर इंस्टॉल होता है और ऑफ़लाइन काम करता है, लेकिन यह नेटिव प्ले स्टोर APK नहीं है। यह प्रोजेक्ट Capacitor के साथ साइन किए गए Android APK/AAB और Google Play Billing के लिए तैयार संरचना में बनाया गया है।',
      plansSection: 'प्लान और मोनेटाइज़ेशन',
      currentPlan: 'वर्तमान प्लान',
      freeTier: 'फ़्री टियर',
      premiumTier: 'PDFSmart प्रीमियम',
      freeFeatures: [
        'सभी 16 मुख्य PDF टूल स्थानीय प्रोसेसिंग के साथ',
        'हिंदी और अंग्रेज़ी इंटरफ़ेस + OCR',
        'कोई विज्ञापन सक्रिय नहीं (वैध SDK और सहमति तक AdMob बंद है)',
      ],
      premiumFeatures: [
        'Android प्ले स्टोर रिलीज़ के लिए प्रस्तावित:',
        'असीमित बैच प्रोसेसिंग',
        'एडवांस हाई-DPI कंप्रेशन प्रोफ़ाइल',
        'Google Play Billing द्वारा विज्ञापन-मुक्त अनुभव',
      ],
      upgradeCta: 'Google Play Billing स्थिति देखें',
      restorePurchases: 'खरीदारी रीस्टोर करें',
      adsDisabledNote: 'वैध AdMob SDK और उपयोगकर्ता सहमति प्रवाह जुड़ने तक विज्ञापन बंद रखे गए हैं।',
      storageSection: 'गोपनीयता और स्थानीय स्टोरेज',
      clearHistory: 'हाल की फ़ाइलों का इतिहास साफ़ करें',
      clearHistoryConfirm: 'इस ब्राउज़र में स्थानीय रूप से सेव सभी हाल की फ़ाइलें हटा दी जाएँगी।',
      historyCleared: 'स्थानीय फ़ाइल इतिहास साफ़ हो गया।',
      legalSection: 'जानकारी और सहायता',
      privacyPolicy: 'गोपनीयता नीति',
      termsOfService: 'सेवा की शर्तें',
      support: 'सहायता और फ़ीडबैक',
      appVersion: 'ऐप संस्करण',
      offlineBanner: 'ऑफ़लाइन मोड — स्थानीय PDF टूल काम करते हैं; AI सुविधाओं के लिए इंटरनेट आवश्यक है।',
    },
  },
};
