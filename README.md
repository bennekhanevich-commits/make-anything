# Make Anything

Make pictures, videos, 3D models, slides, music, voices, documents, tables, web pages and logos in one web page, on a phone or a computer. Every download is free, without watermarks.

**Open it: https://bennekhanevich-commits.github.io/make-anything/**

Everything runs on the visitor's own device. There is no account, no server, no key and no limit.

The writing AI is small and knows few facts, so slides and documents look the topic up on Wikipedia first and name the article as their source. Only the topic words are sent, never letters or stories, and the visitor can turn it off.

The whole site speaks English, Hebrew, Arabic, Spanish, Portuguese, Russian, French and German, with right to left layout for Hebrew and Arabic. It starts in the visitor's own language, and what it makes comes back in the language that was typed.

## The AI inside

Each model downloads once from Hugging Face and is kept in the browser.

| Job | Model | Download | Licence |
|---|---|---|---|
| Writing: English, Spanish, Portuguese, French, German, Arabic, Japanese, Korean, Chinese | LiquidAI LFM2.5 1.2B through wllama (350M on small devices) | 730 MB | LFM Open License |
| Writing: Hebrew | [DictaLM 3.0 1.7B](https://huggingface.co/dicta-il/DictaLM-3.0-1.7B-Instruct) by Dicta | 1.1 GB | Apache 2.0 |
| Writing: Russian and all other languages | Qwen3.5 2B (0.8B on small devices) | 1.3 GB | Apache 2.0 |
| Pictures | [Tiny-SD for browsers](https://huggingface.co/vikasghodke/tiny-sd-webgpu-500mb) through ONNX Runtime | 600 MB | CreativeML OpenRAIL-M |
| Translating picture and music ideas to English | M2M100 418M | 630 MB | MIT |
| AI band | MusicGen small | 660 MB | CC BY-NC 4.0, non-commercial |
| Picture to 3D | Depth Anything V2 small | 30 MB | Apache 2.0 |
| Voice, English (28 voices) | Kokoro 82M | 90 MB | Apache 2.0 |
| Voice, Hebrew (15 voices) | [BlueTTS v3](https://huggingface.co/notmax123/BlueV3-onnx) with [RenikudPlus](https://huggingface.co/notmax123/RenikudPlus), by Maxim Melichov | 510 MB | MIT and Apache 2.0, with [parts](https://huggingface.co/notmax123/BlueV3-onnx/blob/main/LICENSES.md) under OpenRAIL-M, CC BY and CC BY-SA |
| Voice, 31 languages (10 voices each) | [Supertonic 3](https://huggingface.co/Supertone/supertonic-3) by Supertone, in the [Transformers.js build](https://huggingface.co/open-world-group/Supertonic-3-ONNX) | 210 MB | OpenRAIL-M |

Photo videos, 3D names and shapes, the built-in composer, logos, abstract art and files from your own text need no AI at all.

`public/sw.js` adds the two headers that let the AI use every processor core on GitHub Pages.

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
| `src/device.js` | Runs the AI models on the device |
| `src/i18n.js`, `src/lang/` | The site's languages. The English sentence is the key, and a test fails when a translation is missing |
| `src/facts.js` | Finds the matching Wikipedia article and picks its useful sentences |
| `src/rules.js` | The content rule and friendly errors |
| `src/gen/` | The generators that run on the device |
| `src/util.js` | Pure helpers, covered by `test/` |
| `src/main.js` | The interface |

Built with three.js, Mediabunny, PptxGenJS, docx, jsPDF, JSZip, marked, kokoro-js, wllama, Transformers.js and ONNX Runtime Web. Fonts: Bricolage Grotesque and Figtree (OFL).
