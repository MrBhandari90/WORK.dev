# WORK.dev

WORK.dev is a local-first routine and focus-session tracker built with React,
TypeScript, Vite, and Capacitor for Android.

## Requirements

- Node.js 22 or newer
- JDK 21
- Android SDK platform 36 and Android build tools

## Install and run

```sh
npm install
npm run dev
```

## Tests and production build

```sh
npm test
npm run build
```

## Build the Android debug APK

```sh
npx cap sync android
```

On Windows PowerShell:

```powershell
cd android
.\gradlew.bat assembleDebug
```

On macOS or Linux:

```sh
cd android
./gradlew assembleDebug
```

The APK is written to
`android/app/build/outputs/apk/debug/app-debug.apk`.

## Data and backups

Routines and sessions are stored on the device. Backups are readable JSON files;
store and share exported files with care. Android device backup behavior depends
on the device's settings.

No environment variables are currently required. See `.env.example`.
