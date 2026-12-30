# PDFSmart India — Android TWA Packaging Guide

PDFSmart India is already configured as an installable Android PWA (`/manifest.json`, `sw.js`, maskable icons, rich install screenshots, launcher `shortcuts`, local `share_target`, and standalone `/privacy.html` & `/terms.html`).

## Step 1: Deploy to Your Production HTTPS Domain
Android TWA requires a live HTTPS domain (e.g. `https://pdfsmart.example`).

## Step 2: Generate the TWA Android Project with Bubblewrap
```bash
npm install -g @bubblewrap/cli
bubblewrap init --manifest=https://YOUR_DOMAIN/manifest.json
bubblewrap build
```
Save the generated release keystore safely and copy its SHA-256 fingerprint.

## Step 3: Publish Digital Asset Links
Copy `twa/assetlinks.json.example` to `public/.well-known/assetlinks.json`, replace:
- `in.pdfsmart.app` with your real Android `package_name`
- `REPLACE_WITH_RELEASE_KEYSTORE_SHA256_FINGERPRINT` with your real SHA-256 fingerprint (and Google Play App Signing SHA-256 after Play Console upload)

Redeploy your app so `https://YOUR_DOMAIN/.well-known/assetlinks.json` returns HTTP `200` with valid JSON.

## Step 4: Play Console Checklist
- Privacy Policy URL: `https://YOUR_DOMAIN/privacy.html`
- Terms URL: `https://YOUR_DOMAIN/terms.html`
- Update the support email in `public/privacy.html` and `public/terms.html` if you prefer a dedicated support inbox.
- Test on a physical Android phone: Install prompt, Document Scanner camera permission, Downloads, Web Share, launcher shortcuts (long-press icon), Share-to-PDFSmart from File Manager/WhatsApp, and Airplane mode for local tools.
