/** Facts of this site that the common checks read. It names secrets and never holds their values. */
export const profile = {
  /** Name of the package, of the repository and of the production Worker. */
  name: 'web-marcodantonio',
  /** Name of the production database. */
  database: 'db-prod-marcodantonio',
  /** Folder of the site inside its repository, with the final slash. */
  folder: '',
  /** Configuration mode of each database target. */
  targets: { local: 'development', production: 'production' },
  secrets: { production: ['TURNSTILE_SECRET_KEY'] },
  guides: [
    'README.md',
    'AGENTS.md',
    'docs/INDEX.md',
    'docs/CODEBASE.md',
    'docs/QUICK-START.md',
    'docs/DESIGN-SYSTEM.md',
    'docs/COMPONENTS.md',
    'docs/ANIMATION-GUIDE.md',
    'docs/WORKLOG.md',
  ],
  /** Checks that only this site runs after the common ones. */
  checks: {
    wiring: [],
    project: [],
    docs: [],
    server: [],
    ui: [],
  },
  /** SQL files that fill the local database, in order. */
  seeds: [],
}
