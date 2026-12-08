# DammNIKX Coder

**A free, open-source, offline-first coding workbench.** Plan software projects, follow a debugging protocol, inspect pasted code for a small set of known patterns, and download structured starter projects — directly in your browser.

> **Honest scope:** DammNIKX Coder does not contain or connect to an AI model. It has no backend, AI API, account, or runtime dependency. Its coding desk uses deterministic templates and heuristics. It cannot reason over arbitrary code, execute programs, guarantee bug-free results, or provide current knowledge beyond its bundled rules. Treat its output as a starting point and verify it with language-specific tools and human review.

## Features

- Coding desk with project planning, debugging, review, and explanation checklists.
- Local pattern scan for a few common risky constructs.
- Project builder for static websites, dependency-free Node.js services, and Python CLI projects.
- Downloads a ZIP containing source files, a README, an MIT license, a `.gitignore`, and a project SOP.
- Responsive interface, light/dark themes, and no account or API.

## Use it

Open `index.html` in a modern browser, or serve this folder with any static file server. There is no build step or package installation. The web font is an optional Google Fonts stylesheet; the app itself works with local system fonts when offline.

## Publish with GitHub Pages

1. Push this repository to GitHub.
2. Open **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**.
4. Select `main` and `/ (root)`, then save.
5. Wait for the Pages deployment in the repository's **Actions** tab. The site will appear at `https://dammnikx.github.io/AI/`.

The included workflow also publishes the repository root to GitHub Pages on pushes to `main`, once Pages is enabled to use GitHub Actions in repository settings.

## Project structure

```text
.
├── .github/workflows/pages.yml  # GitHub Pages deployment
├── assets/favicon.svg           # Project mark
├── app.js                       # Offline coding workflows and project ZIP generator
├── index.html                   # Application shell
├── styles.css                   # Responsive UI and themes
├── LICENSE                      # MIT license
└── README.md                    # Project guide
```

## Privacy

Prompts and code are processed in the current browser tab and are not uploaded by the application. The optional font stylesheet contacts Google Fonts; remove the `@import` in `styles.css` for a fully network-silent page. Browser theme preference is stored in local storage.

## Contributing

Open an issue with a reproducible example or submit a pull request. Keep the no-model, no-backend, zero-runtime-dependency design; document any new heuristic and its limitations.

## License

MIT. See [LICENSE](LICENSE).
