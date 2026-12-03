# Final Project Part 2 AI Use Log

## Tools and scope

Codex assisted with repository investigation, evidence reconciliation, official-source research, architecture synthesis, Mermaid authoring and rendering, documentation checks, and PDF generation. The existing Part 1 and A8 records disclose earlier AI assistance with implementation, test development and review. This Part 2 added documentation only. [Part 1 AI log](Final-Project-Code-Complete.md#ai-assisted-development-log), [A8 AI log](A8-Design-Patterns.md#ai-use-log)

| Activity | AI work | Evidence or verification |
| --- | --- | --- |
| Repository and Wiki review | Selected the A8 baseline, cloned the Wiki to a temporary folder, and traced feature and test paths. | Read repository instructions and compared branch ancestry and commits. The Wiki clone provided content when the web tool could not open the landing page. |
| External research | Located official legal and accessibility sources, public project use cases, advisories, and the accessibility-audit issue. | Linked sources with limited claims about role, applicability, and what code can establish. No demographic or geographic figures were inferred from names. |
| Evidence consolidation | Recomputed SBOM, OSV and coverage figures and aligned design names to TypeScript source. | The Wiki summary and artifact totals differ. The SAD reports machine-readable figures and defines the counting units. |
| Diagrams and PDF | Authored diagram source, reused verified A8 diagrams, and rendered all figures using the installed Mermaid bundle in headless Chromium. | Checked diagram parsing and SVG output, heading and source link targets, print layout, and PDF text and page information. |
| Validation | Reran feature and application checks and recorded historical evidence separately. | Commands, outcomes, and known evidence gaps are in [Section 9](SAD.md#9-testing). |

## Corrections and limits

The first attachment ended in Section 3. Grant supplied the complete rubric; the draft contents and section order were updated to match. Source checks corrected the editor API stereotype to an interface and clarified the ordering of validation, snapshot preparation and storage on the restore failure paths. The Wiki's draft described the Mermaid size control as proposed, but the final implementation commit and tests show it is present. The regulatory discussion identifies conditions for particular deployers and makes no compliance determination.

The first browser-rendering attempt failed on parallel role associations in the domain diagram. Codex simplified them to one association with two role-labeled scene states and regenerated the figures. PDF inspection tools initially hit sandbox file-access restrictions and succeeded outside the sandbox.

Grant selected the course project, supplied the fork and assignment requirements, and provided the missing rubric text. Codex performed the evidence investigation, drafting, and artifact checks described here. No student-performed PDF, screen reader, or deployment compliance verification is claimed. The remaining evidence limits include separate A7 Red, Green, and Refactor commits, a comparable after-coverage run, a standalone Week 12 artifact, and accessibility and performance measurements.
