# Regenerating the SAD PDF and diagrams

The Markdown in [SAD.md](SAD.md) is the authoritative document and contains the Mermaid source in document order. Each matching `.mmd` and `.svg` is generated in [docs/diagrams](diagrams). Edit the Markdown first, then regenerate. The PDF is a local submission artifact in the repository's ignored `build` directory.

From the repository root with existing dependencies installed:

```powershell
node docs/diagrams/render-sad.mjs
pdfinfo build/Excalidraw-Software-Architecture-Document.pdf
pdftotext -layout build/Excalidraw-Software-Architecture-Document.pdf build/SAD-proof.txt
```

The rendering script uses the installed `marked`, `puppeteer-core`, and Mermaid packages, along with a locally installed Chrome or Edge. If the executable cannot be found, set `SAD_CHROME` to its full path. An optional positional argument sets the PDF output directory. The script regenerates SVGs, checks that every figure parses and loads, and checks for table and figure overflow in the print layout. It resolves relative source links to GitHub so they work in the exported PDF. Implementation links point to the reviewed A8 revision. Links to new documentation resolve on the submission branch once it is pushed.

For the Wiki, paste the contents of `docs/SAD.md` into a page named **Software Architecture Document** and `docs/Resume-Evidence.md` into **Resume Evidence**. Convert repository-relative links to GitHub links pointing to the pushed branch, since the Wiki has a separate repository root. Keep the Mermaid fences in the SAD. The PDF already uses rendered diagrams and absolute links.
