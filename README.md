# DammNIKX Coder

A coding-only local agent for building and debugging software. The browser interface is static and open source; code generation runs on the user's own [Ollama](https://ollama.com) installation. There is no cloud inference service, account, hosted backend, or paid API.

## What it does

- Understands the requested outcome and constraints, then creates an implementation plan.
- Uses an installed local coding model to write and update real project files.
- Makes supplied source files available to the model as local task context.
- Runs a separate reviewer pass for requirement coverage, correctness, security, tests, imports, and file consistency; asks the model to repair concrete defects it finds.
- Builds a complete starter project from a brief and downloads the reviewed files as a ZIP.
- Keeps recent coding context in the current browser session.

The reviewer is another pass from the same model, not a formal proof. The browser cannot run arbitrary generated projects. Run the returned tests and inspect changes before release.

## Start using the hosted site

The site is published at <https://dammnikx.github.io/AI/>. Ollama must be running on the same computer as the browser. This computer already has `qwen2.5-coder:7b` installed; it is selected by default. Other installed local models can be selected in the model menu.

Because the site is hosted on GitHub Pages, allow that exact site origin in Ollama once:

1. Open PowerShell as your normal user and run this command. It preserves any origins already configured and adds only the DammNIKX Coder site:

   ```powershell
   $current = [Environment]::GetEnvironmentVariable('OLLAMA_ORIGINS', 'User'); $origins = @($current -split ',' | Where-Object { $_.Trim() }) + 'https://dammnikx.github.io'; [Environment]::SetEnvironmentVariable('OLLAMA_ORIGINS', (($origins | Select-Object -Unique) -join ','), 'User')
   ```

2. Quit Ollama from its taskbar tray menu, then open Ollama again from the Start menu. Ollama reads user environment variables when it starts.
3. Reload DammNIKX Coder. The model indicator should show **Local model ready**. If needed, open the model menu and choose **Connect & load models**.

This permission is limited to `https://dammnikx.github.io`. Ollama stays bound to the local machine at `127.0.0.1`; do not expose its port to a network. Prompts and attached files are sent from your browser to that local Ollama address. They are not uploaded to this repository or GitHub Pages.

## How the agent works

1. A coding system prompt extracts the request, constraints, assumptions, and acceptance checks.
2. The model returns a concise plan, implementation, tests, and complete changed file contents in structured JSON.
3. For code changes, debugging, reviews, and project builds, a second model call independently checks the proposed files and returns full corrected files when it finds a concrete defect.
4. The browser packages any valid relative file paths into a downloadable ZIP.

Temperature is kept low for repeatable code output. The model, context window, and token limits are configurable in `app.js`; model capability and speed still depend on the selected local model and hardware.

## Run locally

Serve the repository using any static file server and open its local origin. Ollama permits loopback origins by default, so this avoids changing the allowed origin for the hosted page. The app has no build step or runtime package dependencies.

## Structure

```text
.
├── .github/workflows/pages.yml  # GitHub Pages deployment
├── assets/favicon.svg           # Project mark
├── app.js                       # Agent orchestration and Ollama integration
├── index.html                   # Coding workspace and local-model settings
├── styles.css                   # Responsive UI and themes
├── LICENSE                      # MIT license
└── README.md                    # Setup and project guide
```

## License

MIT. See [LICENSE](LICENSE).
