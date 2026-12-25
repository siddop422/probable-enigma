# DEEP DEBT

A night-fishing survival game set on Blackwater Lake.

## Downloads

Windows builds include a portable executable and an installer. Android builds are provided as an installable APK (debug-signed for sideloading).

See the [GitHub Releases](https://github.com/siddop422/probable-enigma/releases) page for downloads and release notes.

## Windows display controls

The game now starts in a normal resizable window. Use the **Display** button inside the game or the **Display** menu in the Windows menu bar to switch between:

- Windowed
- Borderless (fills the primary display without window borders)
- Fullscreen

Window-size presets include 600×400, 640×360, 640×480, 800×450, 800×600, 960×540, 1024×576, 1024×600, 1024×768, 1152×648, and larger sizes up to the primary display resolution. Choosing a size switches to Windowed mode.

Keyboard shortcuts: **F11** fullscreen, **Ctrl+Shift+B** borderless, **Ctrl+Shift+W** windowed, and **Ctrl+Shift+D** open the in-game display panel.

## Offline game assets

The game source is stored as a compressed XZ archive split into text segments so the complete source can be committed safely. The preparation script reconstructs the archive and verifies its SHA-256 before use. Three.js r160 is installed as a pinned dependency and copied into the game package; the game does not load its Three.js module from a CDN.

## Local development

Requirements: Node.js 20+, Python 3, Java 17 and the Android SDK for APK builds.

1. Run `npm install`.
2. Run `npm run prepare:game`.
3. For Windows, run `npx electron-builder --win nsis portable --x64`.
4. For Android, run `npx cap add android`, then `npx cap sync android`, then build with Gradle/JDK 17.
