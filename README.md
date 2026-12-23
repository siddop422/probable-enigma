# DEEP DEBT

A night-fishing survival game set on Blackwater Lake.

## Downloads

Windows builds include a portable executable and an installer. Android builds are provided as an installable APK (debug-signed for sideloading).

See the [GitHub Releases](https://github.com/siddop422/probable-enigma/releases) page for downloads and release notes.

## Offline game assets

The game source is stored as a compressed XZ archive split into text segments so the complete source can be committed safely. The preparation script reconstructs the archive and verifies its SHA-256 before use. Three.js r160 is installed as a pinned dependency and copied into the game package; the game does not load its Three.js module from a CDN.

## Local development

Requirements: Node.js 20+, Python 3, Java 17 and the Android SDK for APK builds.

1. Run `npm install`.
2. Run `npm run prepare:game`.
3. For Windows, run `npx electron-builder --win nsis portable --x64`.
4. For Android, run `npx cap add android`, then `npx cap sync android`, then `cd android && ./gradlew assembleDebug`.

GitHub Actions builds both platforms and publishes a versioned release after both builds succeed.
