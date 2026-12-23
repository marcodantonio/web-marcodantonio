"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, CircleHelp, Map as MapIcon } from "lucide-react";
import Hud from "@/components/explore/hud";
import PlaceCard from "@/components/explore/place-card";
import Result from "@/components/explore/result";
import { useLanguage } from "@/context/language-context";
import { useTheme } from "@/context/theme-context";
import { director } from "@/lib/descent/director";
import type { Explorer, Hud as HudState } from "@/lib/explore/engine";
import type { Game } from "@/lib/explore/scores";
import { PLACES, type PlaceId } from "@/lib/explore/world";
import { homePath } from "@/lib/locale";
import { prefersReducedMotion, useMotionSetting } from "@/lib/motion";
import { PHONE } from "@/lib/stage/config";
import { INK, PALETTES, type Chapter } from "@/lib/stage/palette";

/** Each place has the page colors of a chapter. */
const COLORS: Record<PlaceId, Chapter> = {
  welcome: "home", about: "about", projects: "projects", path: "path", education: "ask", skills: "skills", tesla: "home", dance: "path", contact: "contact",
};

/** The map of blocks, with a small Marco who walks on it. Without 3D, a picture and the same texts stay. */
export default function Explore() {
  const { lang, t } = useLanguage();
  const { theme } = useTheme();
  const motionSetting = useMotionSetting();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLUListElement>(null);
  const stickRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<HTMLCanvasElement>(null);
  const arrowRef = useRef<HTMLElement>(null);
  const engineRef = useRef<Explorer | null>(null);
  const [state, setState] = useState<"loading" | "on" | "off">("loading");
  const [hud, setHud] = useState<HudState | null>(null);
  const [result, setResult] = useState<{ game: Game; value: number } | null>(null);
  const [place, setPlace] = useState<PlaceId | null>(null);
  const [overview, setOverview] = useState(true);
  const [open, setOpen] = useState(false);
  const shown = open && !overview && !hud?.game ? place : null;

  useEffect(() => {
    const canvas = canvasRef.current;
    const labels = labelsRef.current;
    const stick = stickRef.current;
    const chart = chartRef.current;
    const arrow = arrowRef.current;

    if (!canvas || !labels || !stick || !chart || !arrow) {
      return;
    }

    let cancelled = false;

    import("@/lib/explore/engine")
      .then(({ createExplorer }) => createExplorer({
        canvas, stick, chart, arrow,
        labels: Array.from(labels.children) as HTMLElement[],
        still: prefersReducedMotion(),
        // The last part is for the first drawing.
        onLoad: (part) => director.report(part * 0.92),
        quiet: director.quiet,
        onHud: setHud,
        onEnd: (game, value) => setResult({ game, value }),
        onPlace: (next) => {
          setPlace(next);
          setOpen(next !== null);
        },
        onOverview: setOverview,
      }))
      .then((engine) => {
        if (cancelled) {
          return engine.dispose();
        }

        engineRef.current = engine;
        setState("on");
        director.onLeave(engine.leave);
        director.open(engine.start);
      })
      .catch(() => {
        if (!cancelled) {
          setState("off");
          director.open(() => undefined);
        }
      });

    return () => {
      cancelled = true;
      director.onLeave(null);
      engineRef.current?.dispose();
      engineRef.current = null;
      setState("loading");
      setHud(null);
      setPlace(null);
      setOverview(true);
    };
  }, [motionSetting]);

  useEffect(() => {
    const root = document.documentElement;
    const { ground, signal } = PALETTES[theme][COLORS[(!overview && place) || "welcome"]];

    root.style.setProperty("--ground", ground);
    root.style.setProperty("--signal", signal);
    root.style.setProperty("--ink", INK[theme]);
    document.querySelectorAll("meta[name='theme-color']").forEach((meta) => meta.setAttribute("content", ground));
    engineRef.current?.setNight(theme === "dark");
  }, [theme, place, overview, state]);

  useEffect(() => {
    // The card covers the left side, or the upper half on a phone.
    const wide = window.innerWidth >= PHONE;

    engineRef.current?.setShift(wide && (shown || overview) ? (shown ? 200 : 90) : 0, wide ? 0 : window.innerHeight * (shown ? 0.2 : 0.04));
  }, [shown, overview, state]);

  const go = (id: PlaceId) => {
    if (engineRef.current) {
      engineRef.current.go(id);
    } else {
      setPlace(id);
      setOverview(false);
    }

    setOpen(true);
  };

  return (
    <main id="content" data-part="explore" data-state={state} tabIndex={-1}>
      <canvas ref={canvasRef} aria-hidden="true" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {state === "off" && <img src="/explore/map.webp" alt={t.explore.picture} />}
      {/* The buttons under the map do the same, so these are for the pointer only. */}
      <ul ref={labelsRef} data-part="signs" aria-hidden="true">
        {PLACES.map((id) => <li key={id} hidden><button type="button" tabIndex={-1} onClick={() => go(id)}>{t.explore.places[id].name}</button></li>)}
      </ul>
      <header data-state={shown || (state === "on" && !overview) ? "away" : undefined}>
        <h1 data-part="title">{t.explore.title}</h1>
        <p data-part="copy" role="status">{state === "off" ? t.explore.off : t.explore.sub}</p>
      </header>
      <aside data-part="radar" data-on={(state === "on" && !overview) || undefined} data-behind={shown ? "" : undefined}>
        <div aria-hidden="true"><canvas ref={chartRef} /><i ref={arrowRef} /></div>
        {hud && <p><span>{t.explore.coins}</span> <strong>{hud.coins}/{hud.whole}</strong></p>}
      </aside>
      <div ref={stickRef} data-part="stick" data-on={(state === "on" && !overview) || undefined} aria-hidden="true"><i /></div>
      {hud && !overview && <Hud hud={hud} onAct={() => engineRef.current?.act()} />}
      {result && <Result {...result} onClose={() => setResult(null)} onAgain={() => { setResult(null); engineRef.current?.act(); }} />}
      <aside id="explore-help" popover="auto" data-part="help" aria-labelledby="help-title">
        <h2 id="help-title">{t.explore.help.title}</h2>
        <dl>{t.explore.help.keys.map(([key, does]) => <div key={key}><dt><kbd>{key}</kbd></dt><dd>{does}</dd></div>)}</dl>
        <p>{t.explore.help.touch}</p>
        <p>{t.explore.help.goals}</p>
      </aside>
      <section aria-live="polite">{shown && <PlaceCard id={shown} onClose={() => setOpen(false)} />}</section>
      <nav aria-label={t.explore.list}>
        <a href={`${homePath(lang)}#contact`}><ArrowUp aria-hidden="true" />{t.explore.up}</a>
        <button type="button" aria-pressed={overview} disabled={state !== "on"} onClick={() => engineRef.current?.setOverview(!overview)}><MapIcon aria-hidden="true" />{t.explore.map}</button>
        {PLACES.map((id) => (
          <button key={id} type="button" aria-current={!overview && place === id ? "location" : undefined} disabled={state === "loading"} onClick={() => go(id)}>{t.explore.places[id].name}</button>
        ))}
        <button type="button" popoverTarget="explore-help"><CircleHelp aria-hidden="true" />{t.explore.help.title}</button>
      </nav>
    </main>
  );
}
