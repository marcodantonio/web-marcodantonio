# Architecture Decision Records

Every decision this project has taken, newest first. The numbered files in
this directory are the source of truth; this index is generated from them by
`rule_tool_process_adr`, so editing it by hand is work the next call throws away.

## Index

| #                                                                                        | Title                                                                      | Date       | Status   | Tags              |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ---------- | -------- | ----------------- |
| [006](006-separate-web-configuration-from-common-validation.md)                          | Separate web configuration from common validation                          | 2026-12-26 | accepted | architecture, web |
| [005](005-keep-web-behavior-and-local-verification-consistent.md)                        | Keep web behavior and local verification consistent                        | 2026-12-26 | accepted | architecture, web |
| [004](004-verify-web-contracts-across-independent-releases.md)                           | Verify web contracts across independent releases                           | 2026-12-26 | accepted | architecture, web |
| [003](003-keep-portfolio-translations-and-page-metadata-in-the-same-language.md)         | Keep portfolio translations and page metadata in the same language         | 2026-12-26 | accepted | architecture, web |
| [002](002-keep-portfolio-web-checks-local-and-use-browser-apis-for-interface-effects.md) | Keep portfolio web checks local and use browser APIs for interface effects | 2026-12-26 | accepted | architecture, web |
| [001](001-build-the-explore-map-as-one-baked-file-of-small-blocks.md)                    | Build the explore map as one baked file of small blocks                    | 2026-12-23 | accepted | architecture      |

## What each decision says

The opening sentence of each decision and of what it cost, lifted from the
file. Where a line stops short the rest is in the ADR.

| ADR                                                                                      | Decision                                                                                                                                | Consequence                                                                              |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [006](006-separate-web-configuration-from-common-validation.md)                          | Apply the common request limits, log sanitization and browser settings through local adapters.                                          | Each project retains its release workflow.                                               |
| [005](005-keep-web-behavior-and-local-verification-consistent.md)                        | Check shared modules for equality in each checkout.                                                                                     | Every release must pass the complete local suite.                                        |
| [004](004-verify-web-contracts-across-independent-releases.md)                           | Keep the cross-project modules in each web checkout.                                                                                    | Each repository remains independently buildable.                                         |
| [003](003-keep-portfolio-translations-and-page-metadata-in-the-same-language.md)         | Resolve typed Italian and English resources with i18next.                                                                               | Changing the language updates the title, canonical URL, social preview and profile data. |
| [002](002-keep-portfolio-web-checks-local-and-use-browser-apis-for-interface-effects.md) | Use CSS and the Web Animations API for small transitions, GSAP for coordinated animations and Three.js for the scene.                   | The portfolio remains independently deployable.                                          |
| [001](001-build-the-explore-map-as-one-baked-file-of-small-blocks.md)                    | Cut the Blender models into blocks of 20 cm offline, bake the light, keep only the faces that a camera can see, and ship one gzip file. | The map is 4.5 MB and needs no textures or shadows.                                      |

## By theme

Tags carried by 3 or more decisions. A decision appears under every
theme it carries, and the early ADRs that predate the tag field are listed last.

### architecture

- [006](006-separate-web-configuration-from-common-validation.md) Separate web configuration from common validation
- [005](005-keep-web-behavior-and-local-verification-consistent.md) Keep web behavior and local verification consistent
- [004](004-verify-web-contracts-across-independent-releases.md) Verify web contracts across independent releases
- [003](003-keep-portfolio-translations-and-page-metadata-in-the-same-language.md) Keep portfolio translations and page metadata in the same language
- [002](002-keep-portfolio-web-checks-local-and-use-browser-apis-for-interface-effects.md) Keep portfolio web checks local and use browser APIs for interface effects
- [001](001-build-the-explore-map-as-one-baked-file-of-small-blocks.md) Build the explore map as one baked file of small blocks

### web

- [006](006-separate-web-configuration-from-common-validation.md) Separate web configuration from common validation
- [005](005-keep-web-behavior-and-local-verification-consistent.md) Keep web behavior and local verification consistent
- [004](004-verify-web-contracts-across-independent-releases.md) Verify web contracts across independent releases
- [003](003-keep-portfolio-translations-and-page-metadata-in-the-same-language.md) Keep portfolio translations and page metadata in the same language
- [002](002-keep-portfolio-web-checks-local-and-use-browser-apis-for-interface-effects.md) Keep portfolio web checks local and use browser APIs for interface effects

## Operating rules

- Write an ADR with rule_tool_process_adr when the project ADR policy allows it (default: at handoff; mid-task only under full).
- Never rewrite an accepted decision. Supersede it with a new one that says why.
- Never edit this file. Edit the ADR and let the next call regenerate it.
