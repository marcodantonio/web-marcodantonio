# Internationalization Guide

The entire portfolio is bilingual: **Italian (IT)** and **English (EN)**. All UI copy is in `src/i18n/`: `it.ts`, `en.ts`, and `index.ts` with the type.

## How It Works

### The Dictionary Structure

`src/i18n/index.ts` exports:
- **`Lang`** type: `"it" | "en"`
- **`Copy`** type: TypeScript interface for all strings (ensures type safety)
- **`dictionary`** object: `Record<Lang, Copy>` with IT and EN translations

```ts
export const dictionary: Record<Lang, Copy> = {
  it: { /* Italian copy */ },
  en: { /* English copy */ }
}
```

**Key principle:** Every UI string lives here. No hardcoded text in components.

### Page language

Astro selects the initial catalog from the page language. The browser module in src/layouts/language.ts loads a requested catalog before changing the page, cookie or metadata. A newer selection or a scene change cancels pending work. The original 404 address stays intact.

### Using translations in Astro

```astro
---
import { getTranslations, type Lang } from '@/i18n'
interface Props { lang: Lang }
const t = getTranslations(Astro.props.lang)
---
<h1>{t.about.title}</h1>
```

**Accessing translations:**
- Scalars: `t.nav.about`, `t.hero.ctaCV`
- Arrays: `t.about.bio[0]`, `t.hero.chips[1]`
- Nested objects: `t.path.items.bsc.title`

**Note:** All strings are read-only. No string interpolation or dynamic keys.

## Dictionary Structure

### Top-Level Keys

- **`nav`** — navigation labels (6 section anchors)
- **`hero`** — roles and the two buttons
- **`ask`** — chat title, placeholder and example questions
- **`errors`**, **`missing`**, **`crash`** — error messages, 404 page, error page
- **`about`** — about section (title, bio paragraphs, terminal card title)
- **`path`** — timeline of work and studies (dates, titles, places, texts)
- **`skills`** — skills section (title, category names)
- **`projects`** — projects section (project titles, descriptions)
- **`contact`** — contact section (form labels, CTA text)
- **`footer`** — footer line / copyright row

### Example: Timeline

```ts
path: {
  title: "Percorso",
  items: {
    bsc: { when: "Fino a marzo 2025", title: "Laurea triennale in Informatica", where: "Università degli Studi dell'Aquila, 100/110", text: "..." },
    // aptar, thesis, netsons, msc
  },
}
```

## Adding a New String

### Step 1: Identify Location

Decide which section (hero, about, skills, etc.) the string belongs to.

### Step 2: Add to Type Definition

Update the `Copy` interface in `src/i18n/index.ts`:

```ts
type Copy = {
  // ... existing keys
  hero: {
    // ... existing hero fields
    newField: string;  // <-- add here
  }
  // ... rest
}
```

If it's an array or nested object, adjust the type accordingly:
```ts
mySection: {
  items: Array<{ field1: string; field2: string }>;
  labels: Record<string, string>;
}
```

### Step 3: Add to Both Languages

Add the key to both `dictionary.it` and `dictionary.en`:

```ts
it: {
  hero: {
    // ... existing
    newField: "Testo italiano qui"
  }
},
en: {
  hero: {
    // ... existing
    newField: "English text here"
  }
}
```

### Step 4: Use in Component

```astro
<p>{t.hero.newField}</p>
```

**TypeScript will catch missing translations at compile time.**

## Modifying Existing Strings

1. Locate the key in `src/i18n/`
2. Update both `dictionary.it[key]` and `dictionary.en[key]`
3. Refresh the corresponding DOM text or template in the language-change handler

**Example:** Fixing a typo in Italian education title

```ts
it: {
  education: {
    title: "Formazione (fixed typo here)"  // <-- update
  }
},
en: {
  path: {
    title: "Timeline"  // <-- ensure parity
  }
}
```

## Theme + Language Persistence

Both stay for the next visit:

- **Theme:** auto, light or dark in `localStorage.theme`; `src/layouts/palette.ts` sets `data-theme` on `html`
- **Language:** cookie `lang`. `src/lib/locale.ts` reads it on `/`
- **Consent:** cookie `consent`, `yes` or `no`, for six months

On page reload, the page reads the saved preferences.

## HTML in Strings

Some strings contain HTML markup (e.g., `<strong>`, `<br />`):

```ts
  about: {
    bio: [
      "Sono Marco, un <strong>Software Developer</strong> con..."
    ]
  }
```

Use Astro's set:html directive only for reviewed, local biography strings. Render form input and server replies with textContent.

**Security:** This is safe because:
- Strings come from the trusted, version-controlled files
- No user input is ever placed in i18n values
- All HTML must be explicitly written by developers
- **Critical:** Never interpolate user-supplied data into i18n strings
- If you ever need to accept user HTML, sanitize with a library like DOMPurify

Use only simple HTML tags: `<strong>`, `<em>`, `<br />`. Avoid event handlers or script tags.

## Checking for Missing Translations

TypeScript will error if you try to access a non-existent key:

```ts
const t = getTranslations('it')
t.nonexistent.key;  // ❌ TS Error: Property 'nonexistent' does not exist
```

**To add a new section without breaking:**
1. Add the type to `Copy`
2. Add both language dictionaries
3. Re-run `npm run build` or restart dev server

## Best Practices

✓ **Keep strings literal** — no dynamic interpolation in i18n values

✓ **Use simple HTML only** — `<strong>`, `<em>`, `<br />` only (no event handlers)

✓ **Organize by UI section** — nav, hero, about, etc. (one dictionary key per page section)

✓ **Use consistent terminology** — keep equivalent labels aligned across languages

✓ **Test both languages** — toggle language in header, verify all copy updates

✓ **Keep parity** — English and Italian dictionaries should be parallel in structure

✗ **Don't use string concatenation** — avoid `t.first + " " + t.last` (breaks i18n tooling)

✗ **Don't hardcode text** — every UI string goes in `src/i18n/`

Keep interactive controls in the Astro template.

## Future Expansions

To add a new language (e.g., Spanish):

1. Add `"es"` to `Lang` type
2. Add Spanish dictionary to `dictionary`
3. Update header language toggle (add `<button>` for ES)
4. Update TypeScript types (will error on missing ES translations)
5. Test pending language changes and fallback copy

## Debugging Language Issues

**String not updating when language toggles?**
- Check that the handler reads the new catalog and updates the active element
- Verify the key path is correct in `t.section.field`

**Type error for missing translation?**
- Verify the key exists in BOTH `dictionary.it` and `dictionary.en`
- Re-run `npm run build` to clear type cache

**HTML not rendering in string?**
- Check the local biography template for set:html
- Avoid JSX syntax inside i18n strings
