# Architecture Decision Records

Every decision this project has taken, newest first. The numbered files in
this directory are the source of truth; this index is generated from them by
`rule_tool_process_adr`, so editing it by hand is work the next call throws away.

## Index

| #                                                                                        | Title                                                                      | Date       | Status   | Tags                     |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ---------- | -------- | ------------------------ |
| [024](024-define-common-web-behavior-at-the-application-boundary.md)                     | Define common web behavior at the application boundary                     | 2026-12-28 | accepted | api, testing             |
| [023](023-keep-one-local-api-contract-and-explicit-site-policies.md)                     | Keep one local API contract and explicit site policies                     | 2026-12-28 | accepted | api, testing             |
| [022](022-protect-deferred-operations-and-release-inputs.md)                             | Protect deferred operations and release inputs                             | 2026-12-28 | accepted | astro, web               |
| [021](021-simplify-interactive-state-and-form-contracts.md)                              | Simplify interactive state and form contracts                              | 2026-12-28 | accepted | astro, web               |
| [020](020-keep-document-content-in-astro.md)                                             | Keep document content in Astro                                             | 2026-12-28 | accepted | astro, web               |
| [019](019-simplify-native-page-and-request-lifecycles.md)                                | Simplify native page and request lifecycles                                | 2026-12-28 | accepted | astro, web               |
| [018](018-consolidate-native-astro-page-responsibilities.md)                             | Consolidate native Astro page responsibilities                             | 2026-12-28 | accepted | astro, web               |
| [017](017-use-native-astro-configuration-for-route-and-source-resolution.md)             | Use native Astro configuration for route and source resolution             | 2026-12-28 | accepted | astro, web               |
| [016](016-prefer-local-assets-and-native-astro-integrations.md)                          | Prefer local assets and native Astro integrations                          | 2026-12-27 | accepted | astro, web, dependencies |
| [015](015-keep-astro-and-worker-conventions-local-to-each-site.md)                       | Keep Astro and Worker conventions local to each site                       | 2026-12-27 | accepted | astro, web, api          |
| [014](014-require-complete-coverage-across-the-local-web-suites.md)                      | Require complete coverage across the local web suites                      | 2026-12-27 | accepted | web, testing, tooling    |
| [013](013-set-individual-coverage-requirements-for-shared-web-modules.md)                | Set individual coverage requirements for shared web modules                | 2026-12-27 | accepted | web, testing, tooling    |
| [012](012-use-the-same-local-checks-for-shared-web-modules.md)                           | Use the same local checks for shared web modules                           | 2026-12-27 | accepted | web, testing, tooling    |
| [011](011-share-input-parsing-while-retaining-local-form-rules.md)                       | Share input parsing while retaining local form rules                       | 2026-12-27 | accepted | validation, cloudflare   |
| [010](010-keep-browser-tests-and-release-checks-consistent-across-web-projects.md)       | Keep browser tests and release checks consistent across web projects       | 2026-12-27 | accepted | web, testing, cloudflare |
| [009](009-use-native-worker-mail-and-accessible-browser-feedback.md)                     | Use native Worker mail and accessible browser feedback                     | 2026-12-27 | accepted | web, astro, cloudflare   |
| [008](008-separate-reusable-web-behavior-from-site-adapters.md)                          | Separate reusable web behavior from site adapters                          | 2026-12-26 | accepted | web, dependencies        |
| [007](007-isolate-local-mail-capture-and-reuse-web-primitives.md)                        | Isolate local mail capture and reuse web primitives                        | 2026-12-26 | accepted | web, development         |
| [006](006-separate-web-configuration-from-common-validation.md)                          | Separate web configuration from common validation                          | 2026-12-26 | accepted | architecture, web        |
| [005](005-keep-web-behavior-and-local-verification-consistent.md)                        | Keep web behavior and local verification consistent                        | 2026-12-26 | accepted | architecture, web        |
| [004](004-verify-web-contracts-across-independent-releases.md)                           | Verify web contracts across independent releases                           | 2026-12-26 | accepted | architecture, web        |
| [003](003-keep-portfolio-translations-and-page-metadata-in-the-same-language.md)         | Keep portfolio translations and page metadata in the same language         | 2026-12-26 | accepted | architecture, web        |
| [002](002-keep-portfolio-web-checks-local-and-use-browser-apis-for-interface-effects.md) | Keep portfolio web checks local and use browser APIs for interface effects | 2026-12-26 | accepted | architecture, web        |
| [001](001-build-the-explore-map-as-one-baked-file-of-small-blocks.md)                    | Build the explore map as one baked file of small blocks                    | 2026-12-23 | accepted | architecture             |

## What each decision says

The opening sentence of each decision and of what it cost, lifted from the
file. Where a line stops short the rest is in the ADR.

| ADR                                                                                      | Decision                                                                                                                                     | Consequence                                                                              |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [024](024-define-common-web-behavior-at-the-application-boundary.md)                     | Use the same method selection, segment decoding, public error fields, translation loader and concurrent read semantics.                      | Unknown routes and unsupported methods are distinct.                                     |
| [023](023-keep-one-local-api-contract-and-explicit-site-policies.md)                     | Validate the complete document locally.                                                                                                      | Local checks cover the full catalog.                                                     |
| [022](022-protect-deferred-operations-and-release-inputs.md)                             | Record contact delivery claims in D1 before sending.                                                                                         | Local checks require one checked-out tip.                                                |
| [021](021-simplify-interactive-state-and-form-contracts.md)                              | Generate localized project lists with Astro and bind the ranking in the browser.                                                             | Review lifecycle and submission behavior before release.                                 |
| [020](020-keep-document-content-in-astro.md)                                             | Provide localized hero links and timeline markup as Astro slots.                                                                             | Review language changes and navigation before release.                                   |
| [019](019-simplify-native-page-and-request-lifecycles.md)                                | Render static home content in Astro.                                                                                                         | Review navigation, request cancellation and response headers before release.             |
| [018](018-consolidate-native-astro-page-responsibilities.md)                             | Render privacy and API documentation with a static Astro shell.                                                                              | Build output, routing and interactions require local verification before release.        |
| [017](017-use-native-astro-configuration-for-route-and-source-resolution.md)             | Resolve source aliases from tsconfig when present.                                                                                           | Builds will reject URL collisions.                                                       |
| [016](016-prefer-local-assets-and-native-astro-integrations.md)                          | Use the Astro compiler for static images, local Astro Fonts, local SVGs, manual locale routing with i18next and the public astro/zod export. | Keep licenses with the assets and review updates to local fonts and vectors explicitly.  |
| [015](015-keep-astro-and-worker-conventions-local-to-each-site.md)                       | Keep the official Cloudflare adapter in the site configuration.                                                                              | Each repository owns its implementation.                                                 |
| [014](014-require-complete-coverage-across-the-local-web-suites.md)                      | Require 100% of statements, branches, functions and lines overall and for the Worker on complete runs.                                       | The new browser and unit cases have not run.                                             |
| [013](013-set-individual-coverage-requirements-for-shared-web-modules.md)                | Apply full statement, branch, function and line thresholds to each shared module on a full run.                                              | Changes to shared code and its tests require coordinated edits.                          |
| [012](012-use-the-same-local-checks-for-shared-web-modules.md)                           | Keep the npm interface and the local verification plan in sync across the sites.                                                             | Local copies require coordinated updates.                                                |
| [011](011-share-input-parsing-while-retaining-local-form-rules.md)                       | Keep object checks and bounded text parsing in a dependency-free Worker module.                                                              | No extra runtime dependency is needed.                                                   |
| [010](010-keep-browser-tests-and-release-checks-consistent-across-web-projects.md)       | Use Vitest with Playwright for Chrome components and separate projects for Node and the Worker.                                              | Local browser checks require Chrome.                                                     |
| [009](009-use-native-worker-mail-and-accessible-browser-feedback.md)                     | Use the EMAIL binding for live messages, a loopback capture for development and native notifications with inline validation.                 | Sender and destination authorization and actual delivery remain external checks.         |
| [008](008-separate-reusable-web-behavior-from-site-adapters.md)                          | Use a shared mail contract and isolate each local inbox in its own site configuration.                                                       | Local development can run multiple inboxes.                                              |
| [007](007-isolate-local-mail-capture-and-reuse-web-primitives.md)                        | Use the same in-memory loopback mailbox and receipt contract.                                                                                | Reserve port 8027 for this site.                                                         |
| [006](006-separate-web-configuration-from-common-validation.md)                          | Apply the common request limits, log sanitization and browser settings through local adapters.                                               | Each project retains its release workflow.                                               |
| [005](005-keep-web-behavior-and-local-verification-consistent.md)                        | Check shared modules for equality in each checkout.                                                                                          | Every release must pass the complete local suite.                                        |
| [004](004-verify-web-contracts-across-independent-releases.md)                           | Keep the cross-project modules in each web checkout.                                                                                         | Each repository remains independently buildable.                                         |
| [003](003-keep-portfolio-translations-and-page-metadata-in-the-same-language.md)         | Resolve typed Italian and English resources with i18next.                                                                                    | Changing the language updates the title, canonical URL, social preview and profile data. |
| [002](002-keep-portfolio-web-checks-local-and-use-browser-apis-for-interface-effects.md) | Use CSS and the Web Animations API for small transitions, GSAP for coordinated animations and Three.js for the scene.                        | The portfolio remains independently deployable.                                          |
| [001](001-build-the-explore-map-as-one-baked-file-of-small-blocks.md)                    | Cut the Blender models into blocks of 20 cm offline, bake the light, keep only the faces that a camera can see, and ship one gzip file.      | The map is 4.5 MB and needs no textures or shadows.                                      |

## By theme

Tags carried by 3 or more decisions. A decision appears under every
theme it carries, and the early ADRs that predate the tag field are listed last.

### web

- [022](022-protect-deferred-operations-and-release-inputs.md) Protect deferred operations and release inputs
- [021](021-simplify-interactive-state-and-form-contracts.md) Simplify interactive state and form contracts
- [020](020-keep-document-content-in-astro.md) Keep document content in Astro
- [019](019-simplify-native-page-and-request-lifecycles.md) Simplify native page and request lifecycles
- [018](018-consolidate-native-astro-page-responsibilities.md) Consolidate native Astro page responsibilities
- [017](017-use-native-astro-configuration-for-route-and-source-resolution.md) Use native Astro configuration for route and source resolution
- [016](016-prefer-local-assets-and-native-astro-integrations.md) Prefer local assets and native Astro integrations
- [015](015-keep-astro-and-worker-conventions-local-to-each-site.md) Keep Astro and Worker conventions local to each site
- [014](014-require-complete-coverage-across-the-local-web-suites.md) Require complete coverage across the local web suites
- [013](013-set-individual-coverage-requirements-for-shared-web-modules.md) Set individual coverage requirements for shared web modules
- [012](012-use-the-same-local-checks-for-shared-web-modules.md) Use the same local checks for shared web modules
- [010](010-keep-browser-tests-and-release-checks-consistent-across-web-projects.md) Keep browser tests and release checks consistent across web projects
- [009](009-use-native-worker-mail-and-accessible-browser-feedback.md) Use native Worker mail and accessible browser feedback
- [008](008-separate-reusable-web-behavior-from-site-adapters.md) Separate reusable web behavior from site adapters
- [007](007-isolate-local-mail-capture-and-reuse-web-primitives.md) Isolate local mail capture and reuse web primitives
- [006](006-separate-web-configuration-from-common-validation.md) Separate web configuration from common validation
- [005](005-keep-web-behavior-and-local-verification-consistent.md) Keep web behavior and local verification consistent
- [004](004-verify-web-contracts-across-independent-releases.md) Verify web contracts across independent releases
- [003](003-keep-portfolio-translations-and-page-metadata-in-the-same-language.md) Keep portfolio translations and page metadata in the same language
- [002](002-keep-portfolio-web-checks-local-and-use-browser-apis-for-interface-effects.md) Keep portfolio web checks local and use browser APIs for interface effects

### astro

- [022](022-protect-deferred-operations-and-release-inputs.md) Protect deferred operations and release inputs
- [021](021-simplify-interactive-state-and-form-contracts.md) Simplify interactive state and form contracts
- [020](020-keep-document-content-in-astro.md) Keep document content in Astro
- [019](019-simplify-native-page-and-request-lifecycles.md) Simplify native page and request lifecycles
- [018](018-consolidate-native-astro-page-responsibilities.md) Consolidate native Astro page responsibilities
- [017](017-use-native-astro-configuration-for-route-and-source-resolution.md) Use native Astro configuration for route and source resolution
- [016](016-prefer-local-assets-and-native-astro-integrations.md) Prefer local assets and native Astro integrations
- [015](015-keep-astro-and-worker-conventions-local-to-each-site.md) Keep Astro and Worker conventions local to each site
- [009](009-use-native-worker-mail-and-accessible-browser-feedback.md) Use native Worker mail and accessible browser feedback

### architecture

- [006](006-separate-web-configuration-from-common-validation.md) Separate web configuration from common validation
- [005](005-keep-web-behavior-and-local-verification-consistent.md) Keep web behavior and local verification consistent
- [004](004-verify-web-contracts-across-independent-releases.md) Verify web contracts across independent releases
- [003](003-keep-portfolio-translations-and-page-metadata-in-the-same-language.md) Keep portfolio translations and page metadata in the same language
- [002](002-keep-portfolio-web-checks-local-and-use-browser-apis-for-interface-effects.md) Keep portfolio web checks local and use browser APIs for interface effects
- [001](001-build-the-explore-map-as-one-baked-file-of-small-blocks.md) Build the explore map as one baked file of small blocks

### testing

- [024](024-define-common-web-behavior-at-the-application-boundary.md) Define common web behavior at the application boundary
- [023](023-keep-one-local-api-contract-and-explicit-site-policies.md) Keep one local API contract and explicit site policies
- [014](014-require-complete-coverage-across-the-local-web-suites.md) Require complete coverage across the local web suites
- [013](013-set-individual-coverage-requirements-for-shared-web-modules.md) Set individual coverage requirements for shared web modules
- [012](012-use-the-same-local-checks-for-shared-web-modules.md) Use the same local checks for shared web modules
- [010](010-keep-browser-tests-and-release-checks-consistent-across-web-projects.md) Keep browser tests and release checks consistent across web projects

### api

- [024](024-define-common-web-behavior-at-the-application-boundary.md) Define common web behavior at the application boundary
- [023](023-keep-one-local-api-contract-and-explicit-site-policies.md) Keep one local API contract and explicit site policies
- [015](015-keep-astro-and-worker-conventions-local-to-each-site.md) Keep Astro and Worker conventions local to each site

### cloudflare

- [011](011-share-input-parsing-while-retaining-local-form-rules.md) Share input parsing while retaining local form rules
- [010](010-keep-browser-tests-and-release-checks-consistent-across-web-projects.md) Keep browser tests and release checks consistent across web projects
- [009](009-use-native-worker-mail-and-accessible-browser-feedback.md) Use native Worker mail and accessible browser feedback

### tooling

- [014](014-require-complete-coverage-across-the-local-web-suites.md) Require complete coverage across the local web suites
- [013](013-set-individual-coverage-requirements-for-shared-web-modules.md) Set individual coverage requirements for shared web modules
- [012](012-use-the-same-local-checks-for-shared-web-modules.md) Use the same local checks for shared web modules

## Operating rules

- Write an ADR with rule_tool_process_adr when the project ADR policy allows it (default: at handoff; mid-task only under full).
- Never rewrite an accepted decision. Supersede it with a new one that says why.
- Never edit this file. Edit the ADR and let the next call regenerate it.
