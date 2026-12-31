# Kiln

Make pictures, videos, 3D models, slides, music, voices, documents, tables, web pages and logos in one web page, on a phone or a computer. Every download is free, without watermarks.

**Web address, once the repository is public with Pages on: https://bennekhanevich-commits.github.io/kiln/**

## What runs where

| Tool | No account, unlimited, on your device | Online AI |
|---|---|---|
| Picture | Instant abstract art | Puter, or a few per day without an account |
| Video | Your photos with motion, title and music | AI story (Puter), moving clip (Hugging Face) |
| 3D model | Name signs and keychains, picture to relief, shape kit | AI sculptor (Hugging Face) |
| Slides, document, table | From your own text | Written by AI (Puter) |
| Music | Built-in composer | AI band (Hugging Face) |
| Voice | English speech, after a 90 MB download | |
| Web page | | Puter |
| Logo | All of it | |

- **Puter** needs one free sign-in per person. Everyone uses their own free monthly allowance, so the site has no server and no key.
- **Hugging Face** engines have a small free allowance per day. A free account's token, added in Settings, raises it.
- Creations are stored in the browser (IndexedDB) and are never uploaded.

## Work on it

```
npm install
npm run dev      # http://localhost:5199
npm test
npm run build
```

Every push to `main` is tested and built by GitHub Actions. It is also published when the repository is public.

| File | Job |
|---|---|
| `src/tools.js` | The list of tools: their options and what each one does |
| `src/online.js` | Puter: text and pictures |
| `src/net.js` | Hugging Face engines and the content rule |
| `src/gen/` | The generators that run on the device |
| `src/util.js` | Pure helpers, covered by `test/` |
| `src/main.js` | The interface |

Built with three.js, Mediabunny, PptxGenJS, docx, jsPDF, JSZip, marked, kokoro-js and Puter.js. Fonts: Bricolage Grotesque and Figtree (OFL).
