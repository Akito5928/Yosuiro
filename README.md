# Yosuiro

**時間が溶ける、あなただけの空白。**

Yosuiroは、日本のどこかにある「なんとなく長居してしまう場所」を再現する、小さな風景プロジェクトです。

v0.1では、ひとつの用水路を作りました。水の流れを眺め、環境音を聴き、何もしない時間を過ごすためのプロトタイプです。

## Run locally

Requirements: Node.js 22 or later.

```bash
npm install
npm run dev
```

Production build:

```bash
npm run build
npm run preview
```

## Deploy to GitHub Pages

1. Push this repository to GitHub (default branch: `main`).
2. Open **Settings → Pages**.
3. Set **Build and deployment → Source** to **GitHub Actions**.
4. Push to `main`. The workflow in `.github/workflows/deploy.yml` builds and deploys `dist`.

## Controls

- Click **水辺へ** to begin and enable ambient audio.
- Move the pointer or tap to reveal the quiet controls.
- Adjust volume, mute, or enter fullscreen.
- Press `F` to toggle fullscreen.
- Press `M` to mute/unmute.

## v0.1 scope

Included:
- One fixed irrigation-canal scene
- Procedural animated water surface
- Concrete canal banks and bed
- Low, stationary viewing angle
- Procedural water ambience using Web Audio
- Volume, mute, fullscreen
- Lightweight debug controls (press `D`)

Not included:
- Stones, leaves, twigs, sand, dams
- Weather or day/night simulation
- Multiple scenes or save data
- Full fluid simulation

## Technical note

This prototype uses **Three.js + WebGLRenderer** with a custom GLSL water material. This is an intentional compatibility-first choice for the first playable build: it keeps the scene and shader implementation small and works across a wider range of browsers than a WebGPU-only prototype. The rendering layer can be migrated to WebGPU after the visual target is established.

No external image or audio assets are required. The scene and ambient water sound are generated at runtime.
