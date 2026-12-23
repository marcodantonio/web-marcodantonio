import type { TrackId } from "../../lib/stage/timeline.ts";
import { en } from "./en.ts";
import { it } from "./it.ts";

export type Lang = "it" | "en";
/** What can go wrong. The server sends the code, and the page shows the text of its language. */
export type ErrorCode = "security" | "limit" | "invalid" | "failed" | "offline";

export type Copy = {
  nav: { about: string; skills: string; projects: string; experience: string; ask: string; contact: string };
  hero: {
    roles: string[];
    ctaWork: string;
    ctaCV: string;
  };
  about: { title: string; bio: string[] };
  skills: { title: string; categories: Record<string, string> };
  projects: {
    title: string;
    role: string;
    output: string;
    items: Array<{ title: string; short: string; description: string; role: string; output: string }>;
  };
  path: { title: string; items: Record<TrackId, { when: string; title: string; where: string; text: string }> };
  stage: { word: string; thanks: string };
  controls: {
    skip: string;
    sections: string;
    menu: string;
    close: string;
    language: string;
    theme: string;
    themes: { auto: string; light: string; dark: string };
  };
  detector: { link: string; button: string; field: string; skill: string; crate: string; spray: string; pump: string; jar: string; tube: string; drone: string; parrot: string };
  ask: { title: string; sub: string; placeholder: string; chips: string[]; send: string };
  coins: { goal: string; done: string };
  taste: { title: string; note: string; tags: string[]; items: string[] };
  contact: {
    title: string;
    titleEm: string;
    sub: string;
    email: string;
    message: string;
    send: string;
    sending: string;
    sent: string;
  };
  errors: Record<ErrorCode, string>;
  missing: { title: string; sub: string; home: string };
  crash: { title: string; sub: string; retry: string };
  consent: { title: string; text: string; yes: string; no: string; now: Record<"yes" | "no", string>; settings: string };
  privacy: { title: string; sub: string; link: string; parts: Array<{ title: string; lines: string[] }> };
};

export const dictionary: Record<Lang, Copy> = { it, en };

export const isLang = (value: unknown): value is Lang => value === "it" || value === "en";
