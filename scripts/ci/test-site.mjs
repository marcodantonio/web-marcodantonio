import { z } from 'astro/zod'

/** A request schema of this site. The shared Astro validator must accept it. */
export const requestSchema = z.strictObject({ name: z.string() })
/** Stylesheets that build the base controls, in the order of the page. */
export const styles = ['site.css']
/** Computed focus ring: style, width, offset and color. */
export const focusRing = ['solid', '3px', '4px', 'rgb(10, 79, 134)']
/** Columns of the two visit tables that depend on the site. */
export const sectionColumns = [
  ['seen', 'visits', 'seconds_each'],
  ['clicked', 'place', 'clicks', 'visits'],
]
/** Titles of the same two tables. */
export const sectionTitles = ['Chapters seen', 'Buttons used']
/** Published host and the language used when no preference matches. */
export const host = 'marcodantonio.it'
export const fallback = 'it'
