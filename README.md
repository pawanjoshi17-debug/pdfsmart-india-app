# PDFSmart India

**Every PDF Solution in One Place.**

PDFSmart India is an Android-first, privacy-focused Progressive Web App (PWA) providing 16 fully functional PDF and document tools in both **English** and **Hindi (हिन्दी)**. All document processing runs locally inside the user's browser—private documents are never uploaded to external servers.

---

## Included Functional Tools (16)

| Category | Tool | Engine & Capabilities |
| :--- | :--- | :--- |
| **Convert** | Image to PDF | `pdf-lib` + Canvas — multi-image select/camera, reorder, rotate, crop margins, A4/Letter/Fit |
| **Convert** | PDF to Images | `pdfjs-dist` + `jszip` — render pages to JPG/PNG at 1x/2x/3x, page range filter, single or ZIP export |
| **Convert** | Passport Photo | Canvas + `pdf-lib` — India Passport (35×45 mm), PAN (25×35 mm), Stamp (20×25 mm), US (51×51 mm), backdrop replacement, 300 DPI 4×6"/A4 sheets |
| **Convert** | ID Card (A4) | Canvas + `pdf-lib` — Aadhaar, PAN, Voter ID, Driving Licence front + back on 1 printable A4 page (actual CR80 size or large), rotate, swap, grayscale/B&W photocopy filter |
| **Organize** | Merge PDF | `pdf-lib` — multi-PDF validation, page counts, reorder, local combine |
| **Organize** | Split PDF | `pdf-lib` + `pdfjs-dist` + `jszip` — visual thumbnails, custom ranges (`1-3, 5`), every N pages, or all individual pages |
| **Organize** | Compress PDF | `pdf-lib` + `pdfjs-dist` — Exact KB limit (`50/100/200/500 KB` + custom), Lossless, Balanced, Maximum presets with honest before/after byte reporting |
| **Organize** | Organize Pages | `pdf-lib` + `pdfjs-dist` — visual grid to reorder, rotate, duplicate, and delete pages |
| **Scan** | Document Scanner | `getUserMedia` + Canvas homography — live rear camera or gallery, automatic edge detection, draggable 4-corner perspective warp, Color/Grayscale/B&W filters, multi-page PDF export |
| **Scan** | OCR Text Extract | `tesseract.js` + `pdfjs-dist` — local English (`eng`), Hindi (`hin`), and bilingual (`eng+hin`) OCR on images and PDF pages |
| **Edit** | Text & Annotate | `pdf-lib` + `pdfjs-dist` + Canvas — Hindi/English text placement, translucent highlights, freehand ink, undo, permanent export |
| **Edit** | Add Watermark | `pdf-lib` + Canvas — text (English/Hindi) or image/logo watermark with opacity, angle, tiled/corner layout & live preview |
| **Edit** | Sign PDF | `pdf-lib` + localStorage — draw, type, or upload signatures, save locally for reuse, drag to place & resize on any page |
| **Security** | Protect PDF | `jspdf` + `pdfjs-dist` — real local PDF password encryption with print/copy permission flags |
| **Security** | Unlock PDF | `pdfjs-dist` + `pdf-lib` — authorization confirmation checkbox, validates current password, exports unlocked local copy |
| **Security** | Redact / Mask PDF | `pdfjs-dist` + `pdf-lib` — drag permanent black/white masks over sensitive numbers (Aadhaar, phone, bank) burned into flattened page images |

---

## Core Dependencies

- **React 19 + TypeScript + Tailwind CSS v4** — responsive Android-first UI with Light/Dark/System themes
- **`pdf-lib`** — client-side PDF creation, merging, splitting, page rotation/reordering, overlays
- **`pdfjs-dist`** (local bundled worker) — high-fidelity PDF parsing, thumbnail rendering, password verification
- **`jspdf`** — real client-side PDF encryption (`encryption: { userPassword, ownerPassword, userPermissions }`)
- **`tesseract.js`** — client-side OCR supporting English (`eng`) and Hindi (`hin`)
- **`jszip`** — instant bulk ZIP archive export for multi-page splits and image exports
- **`vite-plugin-pwa`** — Web App Manifest, offline service worker caching, install prompt support

---

## Development & Build Commands

```bash
# Install dependencies
npm install

# Run local development server (port 3000)
npm run dev

# Type-check with TypeScript
npm run lint

# Run unit tests
npm test

# Build production bundle (outputs dist/ with PWA manifest and service worker)
npm run build

# Bundle Express server to server.js (used by Dockerfile)
npm run build:server

# Preview production build
npm run preview
```

To run in production using Docker (exposes port `8080`, pass `GEMINI_API_KEY` at runtime for optional AI Summary / AI Chat):

```bash
docker build -t pdfsmart-india .
docker run -p 8080:8080 -e GEMINI_API_KEY="your-key" pdfsmart-india
```

---

## PWA vs. Native Android APK (Capacitor Packaging Guide)

**Important distinction:** An installable Progressive Web App (PWA) adds PDFSmart India to an Android home screen with offline support, but it is **not** a native Android APK/AAB distributed through Google Play.

This codebase is structured cleanly for **Capacitor** packaging when you are ready to ship a native Android APK/AAB:

```bash
# 1. Build the production web bundle
npm run build

# 2. Install Capacitor core, CLI, and Android platform
npm install @capacitor/core @capacitor/android
npm install -D @capacitor/cli

# 3. Initialize Capacitor (pointing webDir to "dist")
npx cap init "PDFSmart India" "in.pdfsmart.app" --web-dir=dist

# 4. Add the Android project & sync assets
npx cap add android
npx cap sync android

# 5. Open in Android Studio to configure signing & build APK/AAB
npx cap open android
```

### Native Android Integrations (Integration Points Prepared in `src/lib/monetization.ts`)
- **Camera & Filesystem**: Optional `@capacitor/camera`, `@capacitor/filesystem`, and `@capacitor/share` plugins can upgrade the browser APIs with native Android intents.
- **Google AdMob**: Disabled by default (`adsEnabled: false`). Connect `@capacitor-community/admob` and Google User Messaging Platform (UMP) consent flow inside `adMobAdapter` before enabling ads.
- **Google Play Billing**: No fake purchases are hardcoded. Connect a Play Billing plugin (e.g., `@capgo/native-purchases` or `cordova-plugin-purchase`) with backend receipt verification inside `playBillingAdapter` for Premium subscriptions.

---

## Testing Checklist

- **Valid PDFs & Images**: Single-page and multi-page PDFs, rotated smartphone photos, PNG/WebP/JPG inputs.
- **Invalid & Corrupted Files**: Non-PDF files renamed to `.pdf` (caught via `%PDF-` magic byte check), 0-byte files, oversized files (>100 MB rejected, >25 MB warning).
- **Encrypted PDFs**: Verify Merge/Split/Compress/Organize gracefully reject locked PDFs and direct users to Unlock PDF; verify Protect PDF generates an encrypted PDF that Unlock PDF rejects on wrong password and unlocks on correct password.
- **Honest Compression**: Verify Compress PDF displays exact before/after byte sizes and never claims compression when output size ≥ input size.
- **Bilingual & Hindi**: Switch EN/हिन्दी across all screens, run Hindi OCR (`hin` / `eng+hin`), and add Hindi text annotations & watermarks.
