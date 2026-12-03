# Hanyar Tsira — Mobile App & GitHub Guide

This repository is ready for **Web/PWA (GitHub Pages)** and **Native Android / iOS (Capacitor)**.

## 1. GitHub Push (Automatic Web PWA + Android APK)
When you push changes to your GitHub repository (`main` or `master`):
1. **PWA Website:** `.github/workflows/deploy.yml` builds and deploys the Progressive Web App to GitHub Pages.
2. **Android APK:** `.github/workflows/android-apk.yml` automatically builds an installable Android APK (`app-debug.apk`).
   - Open your GitHub repository → **Actions** tab → click **Build Hanyar Tsira Android APK** → download **Hanyar-Tsira-Android-APK** under **Artifacts**.

### Required GitHub Repository Variables / Secrets
In **GitHub Repo → Settings → Secrets and variables → Actions**, add:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

### Supabase Auth Redirect URLs
In **Supabase Dashboard → Authentication → URL Configuration → Redirect URLs**, add both:
- Your GitHub Pages URL (e.g. `https://YOUR_USERNAME.github.io/YOUR_REPO/`)
- Native APK OAuth Callback: `com.hanyartsira.app://auth/callback`

---

## 2. Building Locally After Downloading Repository ZIP
Requirements: **Node.js 22+**, **Java 21**, and **Android Studio** (for Android) or **Xcode** (for iOS on macOS).

```bash
npm install --legacy-peer-deps
npm install -D --legacy-peer-deps @capacitor/cli@^9.0.0 @capacitor/android@^9.0.0
npx cap add android
npm run mobile:android
```

To build only the web & PWA bundle locally:
```bash
npm run mobile:build
```

---

## Takaitaccen Bayani (Hausa)
1. Da zarar ka yi **Push changes to GitHub**, GitHub zai gina shafin **PWA** kuma ya samar da **Android APK** mai sauƙin saukewa a cikin **Actions → Build Hanyar Tsira Android APK → Artifacts**.
2. Idan kana son gina Google Sign-In a cikin wayar Android APK, ƙara `com.hanyartsira.app://auth/callback` a cikin **Supabase → Authentication → URL Configuration → Redirect URLs**.
