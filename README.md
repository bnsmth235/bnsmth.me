# bnsmth.me

Personal portfolio site built with React, TypeScript, and Vite.

## Project layout

- Root config files live at the repository root.
- App source files live in `bnsmth.me/src`.
- Static assets served by Vite live in `bnsmth.me/public`.
- The separate wedding invitation, components, styles, and assets live in `wedding/`.

## Requirements

- Node.js 20.9 or newer
- npm

## Install dependencies

```bash
npm install
```

## Run locally

Start the Vite dev server from the repository root:

```bash
npm run dev
```

Vite will print the local URL, usually `http://localhost:5173`.

## Build for production

```bash
npm run build
```

The production build output is written to `bnsmth.me/dist`, including the portfolio
at `/` and the wedding invitation at `/wedding/`.

## Preview the production build

```bash
npm run preview
```

## Available scripts

- `npm run dev` starts the local development server.
- `npm run build` type-checks the app and creates a production build.
- `npm run preview` serves the production build locally.
- `npm run lint` runs ESLint.
- `npm run test:wedding` checks wedding routing, indexing metadata, photo ordering,
  captions, and navigation.
- `npm run photos:wedding` prepares optimized static wedding photos.

## Wedding invitation

Open `http://localhost:5173/wedding/` while the dev server is running. Wedding
details and registry/Venmo URLs are in `wedding/config.ts`. If changing the names,
date, location, or domain, also update the metadata and no-JavaScript content in
`wedding/index.html`.

The invitation uses the floral artwork extracted from the supplied invitation PDF.
The image is embedded in `wedding/assets/floral.svg`, with no external image or
font service required. Cormorant Garamond is self-hosted in `wedding/assets/fonts.css`;
its license is in `wedding/assets/FONT-LICENSE.txt`.

The page includes staggered scroll reveals, floral parallax, and a reading-progress
indicator. The meadow image scrolls at 37.5% of the page speed, without an entrance
zoom or wipe. Lenis provides wheel damping, momentum, and smooth anchor navigation;
touch scrolling remains native and the photo viewer pauses page scrolling.
Reduced-motion preferences disable decorative motion and scroll smoothing.
Reveal content stays visible if animation support is unavailable.

### Adding photos

Place JPEG, PNG, WebP, or AVIF files directly in `wedding/assets/photos/`.
Both lowercase and uppercase extensions are supported. HEIC files and videos are
excluded; convert HEIC photos to JPEG before adding them to the album.

`npm run dev`, `npm run build`, and the wedding tests automatically prepare display
images (up to 1800 pixels) and thumbnails (up to 640 pixels). The generated WebP
files live in the ignored `wedding/.generated/` folder. Originals are untouched
and excluded from the deployed image bundle. After adding photos to a running dev
server, run `npm run photos:wedding`; redeploy to publish changes.

Homepage selections and the first album photos are configured in `wedding/photos.ts`.
Remaining photos sort by filename, with readable captions for camera filenames.
The album shows 18 photos initially and loads more on request. The viewer supports
arrow keys and horizontal touch swipes while preserving vertical and pinch
gestures. Empty folders show
“Photos coming soon.” Sharp runs only during photo preparation; the site remains
fully static with no image-processing service or gallery library.

### Cloudflare Pages

Use the existing Pages project with the repository root as the root directory,
`npm run build` as the build command, and `bnsmth.me/dist` as the output directory.
The root `.node-version` selects Node 22 for Cloudflare's photo-preparation step.
Vite emits a separate `wedding/index.html`; Pages serves it at `/wedding/` and
normalizes `/wedding` to that directory route. No backend, Functions, or SPA
rewrite is needed for the wedding page. Check both URLs and refresh behavior on a
Pages preview after deployment.

Keep each asset below Cloudflare Pages’ 25 MiB limit. On the Free plan, the entire
site must also remain within 20,000 files. The invitation requests no search
indexing and is absent from portfolio navigation, but the page and photos are
publicly accessible to anyone with their URLs.
