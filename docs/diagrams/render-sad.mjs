import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { marked } from "marked";
import puppeteer from "puppeteer-core";

const root = fileURLToPath(new URL("../../", import.meta.url));
const docs = path.join(root, "docs");
const diagramsDir = path.join(docs, "diagrams");
const outputDir = path.resolve(process.argv[2] ?? path.join(root, "build"));
const implementation = "2a5540ae49bbc4b890486a42c08a4a093feef60f";
const submission = "feat/final-project-part-2";
const repository = "https://github.com/gpetitt/excalidraw";
const figures = [
  ["system-use-cases", "Web application use cases"],
  ["domain-model", "Conceptual drawing and history model"],
  ["repository-design", "Repository and snapshot types"],
  ["strategy-editor-design", "Editor integration and comparison strategies"],
  ["draw-export-ssd", "Drawing creation and PNG export system sequence"],
  ["collaboration-ssd", "Live collaboration system sequence"],
  ["history-ssd", "Version History system sequence"],
  ["save-sequence", "Saving a checkpoint"],
  ["compare-sequence", "Comparing two checkpoints"],
  ["restore-sequence", "Restoring a checkpoint"],
  ["logical-architecture", "Logical architecture and dependencies"],
  ["grasp-cohesion", "Restoration responsibilities after extraction"],
  ["command", "Command participants"],
  ["observer", "Observer participants"],
  ["adapter", "Adapter participants"],
  ["trust-boundaries", "Data flows and trust boundaries"],
  ["misuse-cases", "Misuse cases and threatened operations"],
  ["restore-activity", "Restoration activity"],
  ["history-state", "Version History dialog states"],
];
const sad = readFileSync(path.join(docs, "SAD.md"), "utf8");
const blocks = [...sad.matchAll(/^```mermaid\r?\n([\s\S]*?)^```\s*$/gm)];
if (blocks.length !== figures.length) {
  throw new Error(
    `Expected ${figures.length} Mermaid blocks, found ${blocks.length}`,
  );
}

const browserPath = [
  process.env.SAD_CHROME,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((candidate) => candidate && existsSync(candidate));
if (!browserPath) {
  throw new Error("Set SAD_CHROME to a local Chrome or Edge executable.");
}

const css = `
  * { box-sizing: border-box; }
  body { margin: 0 auto; color: #17253b; font: 10.5pt/1.48 Arial, sans-serif; max-width: 7.04in; }
  h1 { font-size: 35pt; line-height: 1.12; margin: 0 0 0.35in; color: #10223d; }
  h2 { font-size: 22pt; line-height: 1.18; margin: 0.22in 0 0.18in; color: #173b63; }
  h2, h3 { break-after: avoid; }
  h3 { font-size: 13pt; margin: 0.22in 0 0.07in; color: #173b63; }
  p { margin: 0.07in 0 0.13in; orphans: 3; widows: 3; }
  a { color: #124775; text-decoration: underline; text-underline-offset: 2px; }
  code { font: 0.91em Consolas, monospace; overflow-wrap: anywhere; }
  pre { background: #f1f5fa; border-left: 3px solid #37678e; padding: 0.12in; white-space: pre-wrap; break-inside: avoid; }
  table { width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 9.4pt; margin: 0.14in 0; }
  th, td { text-align: left; vertical-align: top; border: 1px solid #cdd9e5; padding: 0.07in; overflow-wrap: anywhere; }
  th { color: #143454; background: #eaf1f8; }
  thead { display: table-header-group; }
  tr, li { break-inside: avoid; }
  li { margin: 0.04in 0; }
  figure { margin: 0.15in 0; padding: 0.1in; border: 1px solid #d4e1ef; border-radius: 6px; break-inside: avoid; }
  figure img { display: block; margin: auto; width: auto; height: auto; max-width: 100%; max-height: 6.9in; }
  figcaption { margin-top: 0.09in; text-align: center; font-size: 9.5pt; color: #284764; }
  .cover { break-after: page; padding: 1.68in 0.18in 0; border-top: 8px solid #1f557e; }
  .cover p { font-size: 13pt; }
  .cover code { font-size: 10pt; }
  .contents { break-after: page; }
  .contents li { margin: 0.11in 0; font-size: 12pt; }
`;

mkdirSync(outputDir, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: browserPath,
  headless: true,
  args: ["--disable-gpu"],
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 816, height: 1056 });
  await page.setContent("<!doctype html><html><body></body></html>");
  await page.addScriptTag({
    path: path.join(root, "node_modules/mermaid/dist/mermaid.min.js"),
  });
  const sources = blocks.map(
    ([, source]) => source.replaceAll("\r\n", "\n").trim() + "\n",
  );
  const rendered = await page.evaluate(async (sources) => {
    window.mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      deterministicIds: true,
      deterministicIDSeed: "excalidraw-sad",
      theme: "base",
      themeVariables: {
        fontFamily: "Arial, sans-serif",
        primaryColor: "#eef5fb",
        primaryTextColor: "#132a45",
        primaryBorderColor: "#567a9c",
        secondaryColor: "#e6edf7",
        lineColor: "#45698b",
        fontSize: "15px",
      },
      htmlLabels: false,
      flowchart: {
        htmlLabels: false,
        nodeSpacing: 20,
        rankSpacing: 42,
        curve: "linear",
      },
      class: { hideEmptyMembersBox: true },
      sequence: {
        actorMargin: 20,
        messageMargin: 25,
        boxMargin: 6,
        mirrorActors: false,
        width: 112,
        height: 39,
        wrap: true,
      },
    });
    const result = [];
    for (const [index, source] of sources.entries()) {
      try {
        const parsed = await window.mermaid.parse(source);
        const { svg } = await window.mermaid.render(
          `sad-diagram-${index + 1}`,
          source,
        );
        const parsedSvg = new DOMParser().parseFromString(svg, "image/svg+xml");
        const viewBox = parsedSvg.documentElement.getAttribute("viewBox");
        if (
          parsedSvg.querySelector("parsererror") ||
          !viewBox ||
          !parsedSvg.querySelector("text")
        ) {
          throw new Error("Rendered SVG has no valid labeled viewBox");
        }
        result.push({ type: parsed.diagramType, svg, viewBox });
      } catch (error) {
        throw new Error(`Diagram ${index + 1}: ${error.message}`);
      }
    }
    return result;
  }, sources);

  let index = 0;
  const printMarkdown = sad.replace(
    /^```mermaid\r?\n([\s\S]*?)^```\s*$/gm,
    () => {
      const [name, caption] = figures[index];
      const diagram = rendered[index];
      const number = ++index;
      writeFileSync(path.join(diagramsDir, `${name}.mmd`), sources[number - 1]);
      writeFileSync(path.join(diagramsDir, `${name}.svg`), diagram.svg + "\n");
      const image = Buffer.from(diagram.svg).toString("base64");
      console.log(
        `Figure ${number}: ${name} (${diagram.type}, ${diagram.viewBox})`,
      );
      return `<figure><img src="data:image/svg+xml;base64,${image}" alt="${caption}"><figcaption>Figure ${number}. ${caption}</figcaption></figure>\n\n`;
    },
  );

  const parts = printMarkdown.split(/^## (?=Contents|\d+\. )/gm);
  const headingId = (text) =>
    text
      .toLowerCase()
      .replace(/[^a-z0-9 -]/g, "")
      .replaceAll(" ", "-");
  const main = parts
    .slice(1)
    .map((section, index) => {
      const newline = section.indexOf("\n");
      const heading = section.slice(0, newline).trim();
      return `<section class="${
        index === 0 ? "contents" : "chapter"
      }"><h2 id="${headingId(heading)}">${heading}</h2>${marked.parse(
        section.slice(newline + 1),
      )}</section>`;
    })
    .join("\n");
  await page.setContent(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Excalidraw Software Architecture Document</title><style>${css}</style></head><body><header class="cover">${marked.parse(
      parts[0],
    )}</header><main>${main}</main></body></html>`,
    {
      waitUntil: "load",
    },
  );
  await page.emulateMediaType("print");

  const relativeLinks = await page.$$eval("a", (links) =>
    links
      .map((link) => link.getAttribute("href"))
      .filter((href) => !/^(https?:|#)/.test(href)),
  );
  const targets = Object.fromEntries(
    relativeLinks.map((href) => {
      const [encoded, fragment] = href.split("#");
      const target = path.posix.normalize(
        path.posix.join("docs", decodeURIComponent(encoded)),
      );
      const absolute = path.join(root, target);
      if (!existsSync(absolute)) {
        throw new Error(`Missing source link: ${href}`);
      }
      const isFinalDoc =
        /^docs\/(SAD|Resume-Evidence|Final-Part-2-AI-Use-Log)/.test(target);
      const object = statSync(absolute).isDirectory() ? "tree" : "blob";
      return [
        href,
        `${repository}/${object}/${
          isFinalDoc ? submission : implementation
        }/${target.split("/").map(encodeURIComponent).join("/")}${
          fragment ? "#" + fragment : ""
        }`,
      ];
    }),
  );
  const layout = await page.evaluate(async (targets) => {
    for (const link of document.querySelectorAll("a")) {
      const href = link.getAttribute("href");
      if (targets[href]) link.href = targets[href];
      if (href.startsWith("#") && !document.getElementById(href.slice(1))) {
        throw new Error(`Missing contents target ${href}`);
      }
    }
    const images = [...document.querySelectorAll("figure img")];
    await Promise.all(images.map((image) => image.decode()));
    for (const table of document.querySelectorAll("table")) {
      const headings = [...table.querySelectorAll("thead th")];
      const widths = { 2: [28, 72], 3: [25, 27, 48], 4: [17, 23, 27, 33] }[
        headings.length
      ];
      headings.forEach((heading, index) => {
        heading.style.width = widths ? `${widths[index]}%` : "";
      });
    }
    const right = document.body.getBoundingClientRect().right;
    const overflow = [...document.querySelectorAll("table, figure")].filter(
      (element) =>
        element.getBoundingClientRect().right > right + 1 ||
        element.scrollWidth > element.clientWidth + 1,
    );
    return {
      chapters: document.querySelectorAll(".chapter").length,
      images: images.length,
      tables: document.querySelectorAll("table").length,
      overflow: overflow.length,
    };
  }, targets);
  if (
    layout.chapters !== 12 ||
    layout.images !== figures.length ||
    layout.overflow
  ) {
    throw new Error(`PDF layout check failed: ${JSON.stringify(layout)}`);
  }
  console.log(`Print layout: ${JSON.stringify(layout)}`);
  const pdf = path.join(
    outputDir,
    "Excalidraw-Software-Architecture-Document.pdf",
  );
  await page.pdf({
    path: pdf,
    format: "Letter",
    printBackground: true,
    displayHeaderFooter: true,
    headerTemplate: "<span></span>",
    footerTemplate:
      '<div style="width:100%;margin:0 0.72in;color:#52677e;font:8px Arial;display:flex;justify-content:space-between;"><span>CSCI 360 · Excalidraw Software Architecture Document</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
    margin: {
      top: "0.68in",
      bottom: "0.68in",
      left: "0.72in",
      right: "0.72in",
    },
  });
  console.log(pdf);
} finally {
  await browser.close();
}
