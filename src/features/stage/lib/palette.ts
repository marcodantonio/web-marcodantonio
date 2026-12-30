import type { ExplicitTheme as Theme } from '@/lib/theme-preference'

export const CHAPTERS = ['home', 'about', 'projects', 'path', 'skills', 'ask', 'contact'] as const
export type Chapter = (typeof CHAPTERS)[number]

/** `signal` is the readable accent. */
export type Palette = { ground: string; signal: string }
export type Side = 'left' | 'right'

/** Where the text stands on wide screens. The 3D body takes the other side. */
export const TEXT_SIDE: Record<Chapter, Side> = {
  home: 'left',
  about: 'left',
  projects: 'right',
  path: 'left',
  skills: 'left',
  ask: 'right',
  contact: 'left',
}

export const INK: Record<Theme, string> = { light: '#14162b', dark: '#f3f4fa' }

/** Six block colors for each shape. The last one marks what is in focus. */
export const PAINTS: Record<Chapter, readonly string[]> = {
  // deep water, lagoon, foam, sand, coral, mango
  home: ['#0a6fd1', '#12c4cf', '#f4fffb', '#ffd98a', '#ff5a4d', '#ffb01f'],
  // sun ray, second ray, then spare tones
  about: ['#ff9d1f', '#ffcf3d', '#ff6b3d', '#12b8a6', '#e63973', '#fff2c2'],
  // The worlds of the projects have their own colors, in `TOYS`.
  projects: ['#1d3a5c', '#e0a63f', '#35b53a', '#0f7a3d', '#ff3f7f', '#ffc21a'],
  // work, studies, circuit board, chassis, thesis, light
  path: ['#57c92f', '#12b9d6', '#2f6f8f', '#1d2f52', '#ff4f8b', '#ffcc1f'],
  // leaf, lagoon, coral, chassis, steel, mango
  skills: ['#46c936', '#10bcd6', '#ff4f7b', '#1b2c50', '#eef6fb', '#ffab1f'],
  // sea, shallow water, sand, jungle, lava, spark
  ask: ['#0b7fe0', '#1ecfd2', '#ffdc8c', '#2fae3c', '#ff5533', '#fff6d6'],
  // sunset from top to bottom, then the side of the letters
  contact: ['#fffbe0', '#ffe75c', '#ff2f7d', '#a11a8c', '#2b1550', '#ffffff'],
}

export const PALETTES: Record<Theme, Record<Chapter, Palette>> = {
  light: {
    home: { ground: '#c3edfa', signal: '#0a4f86' },
    about: { ground: '#ffe3bd', signal: '#98203f' },
    projects: { ground: '#dbf2b6', signal: '#245c14' },
    path: { ground: '#ffd3d6', signal: '#8f1a4b' },
    skills: { ground: '#aeeae1', signal: '#0a5450' },
    ask: { ground: '#ffe487', signal: '#713700' },
    contact: { ground: '#ff9a62', signal: '#4a0d2a' },
  },
  dark: {
    home: { ground: '#052438', signal: '#7fe3f2' },
    about: { ground: '#38112b', signal: '#ffc477' },
    projects: { ground: '#0a2a14', signal: '#b7ec6a' },
    path: { ground: '#3a1024', signal: '#ffaacb' },
    skills: { ground: '#03302f', signal: '#7deccb' },
    ask: { ground: '#2f2004', signal: '#ffd95c' },
    contact: { ground: '#4a1508', signal: '#ffc08a' },
  },
}

const luminance = (hex: string) => {
  const channel = (at: number) => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255

    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }

  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
}

export function contrast(a: string, b: string): number {
  const [one, two] = [luminance(a), luminance(b)]

  return (Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05)
}
