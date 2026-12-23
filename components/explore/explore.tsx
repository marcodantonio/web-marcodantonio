"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUp, Camera, CircleHelp, Flag, Map as MapIcon, Volume2, VolumeX } from "lucide-react";
import Hud from "@/components/explore/hud";
import MissionEnd from "@/components/explore/mission-end";
import Missions from "@/components/explore/missions";
import Photo from "@/components/explore/photo";
import PlaceCard from "@/components/explore/place-card";
import Result from "@/components/explore/result";
import { useLanguage } from "@/context/language-context";
import { useTheme } from "@/context/theme-context";
import { director } from "@/lib/descent/director";
import type { Sky } from "@/lib/explore/atmosphere";
import type { Explorer, Hud as HudState } from "@/lib/explore/engine";
import type { MissionId } from "@/lib/explore/missions";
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

/** The page takes this much of the red of the evening and of the volcano, in percent. White words need a darker page. */
const RED = { light: { evening: 64, fire: 74 }, dark: { evening: 30, fire: 26 } };

/** The map of blocks, with a small Marco who walks on it. Without 3D, a picture and the same texts stay. */
export default function Explore() {
  const { lang, t } = useLanguage();
  const { theme, preference, lend } = useTheme();
  const motionSetting = useMotionSetting();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLUListElement>(null);
  const stickRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<HTMLCanvasElement>(null);
  const arrowRef = useRef<HTMLElement>(null);
  const flagRef = useRef<HTMLElement>(null);
  const engineRef = useRef<Explorer | null>(null);
  const [state, setState] = useState<"loading" | "on" | "off">("loading");
  const [hud, setHud] = useState<HudState | null>(null);
  const [result, setResult] = useState<{ game: Game; value: number } | null>(null);
  const [place, setPlace] = useState<PlaceId | null>(null);
  const [overview, setOverview] = useState(true);
  const [open, setOpen] = useState(false);
  const [sky, setSky] = useState<Sky | null>(null);
  const [mission, setMission] = useState<MissionId | null>(null);
  const [photo, setPhoto] = useState(false);
  const [sounds, setSounds] = useState(true);
  const shown = open && !overview && !photo && !hud?.game ? place : null;

  useEffect(() => {
    const canvas = canvasRef.current;
    const labels = labelsRef.current;
    const stick = stickRef.current;
    const chart = chartRef.current;
    const arrow = arrowRef.current;
    const flag = flagRef.current;

    if (!canvas || !labels || !stick || !chart || !arrow || !flag) {
      return;
    }

    let cancelled = false;

    import("@/lib/explore/engine")
      .then(({ createExplorer }) => createExplorer({
        canvas, stick, chart, arrow, flag,
        labels: Array.from(labels.children) as HTMLElement[],
        still: prefersReducedMotion(),
        // The last part is for the first drawing.
        onLoad: (part) => director.report(part * 0.92),
        quiet: director.quiet,
        onHud: setHud,
        onEnd: (game, value) => setResult({ game, value }),
        onDone: setMission,
        onSky: setSky,
        onPhoto: () => setPhoto(true),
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
        setSounds(engine.sounds);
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
      setSky(null);
      setPhoto(false);
    };
  }, [motionSetting]);

  useEffect(() => {
    const root = document.documentElement;
    const { ground, signal } = PALETTES[theme][COLORS[(!overview && place) || "welcome"]];

    // The page has the color of the sky, so the end of the sea is never a line.
    root.style.setProperty("--ground", `color-mix(in oklab, color-mix(in oklab, ${ground}, #ffa06e ${(sky?.dusk ?? 0) * RED[theme].evening}%), #ff7048 ${(sky?.ember ?? 0) * RED[theme].fire}%)`);
    root.style.setProperty("--signal", signal);
    root.style.setProperty("--ink", INK[theme]);
    document.querySelectorAll("meta[name='theme-color']").forEach((meta) => meta.setAttribute("content", ground));
  }, [theme, place, overview, sky]);

  useEffect(() => {
    engineRef.current?.setLight(preference, theme);
  }, [preference, theme, state]);

  // At night the page is dark too, but a visitor who chose a theme keeps it.
  useEffect(() => lend(sky?.theme ?? null), [sky?.theme, lend]);
  useEffect(() => () => lend(null), [lend]);

  useEffect(() => {
    engineRef.current?.setPhoto(photo);
  }, [photo]);

  const leavePhoto = useCallback(() => setPhoto(false), []);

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
    <main id="content" data-part="explore" data-state={state} data-photo={photo || undefined} tabIndex={-1}>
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
        <div aria-hidden="true"><canvas ref={chartRef} /><b ref={flagRef} hidden /><i ref={arrowRef} /></div>
        {hud && <p><span>{t.explore.coins}</span> <strong>{hud.coins}/{hud.whole}</strong></p>}
        {hud && hud.crowd > 1 && <p><span>{t.explore.crowd}</span> <strong>{hud.crowd}</strong></p>}
      </aside>
      <div ref={stickRef} data-part="stick" data-on={(state === "on" && !overview) || undefined} aria-hidden="true"><i /></div>
      {hud && !overview && !photo && <Hud hud={hud} onAct={() => engineRef.current?.act()} />}
      {result && <Result {...result} onClose={() => setResult(null)} onAgain={() => { setResult(null); engineRef.current?.act(); }} />}
      {mission && <MissionEnd id={mission} onClose={() => setMission(null)} />}
      {photo && <Photo onTake={() => engineRef.current?.photograph() ?? Promise.resolve(null)} onLeave={leavePhoto} />}
      <Missions now={hud?.quest?.id ?? null} done={hud?.done ?? []} onPick={(id) => engineRef.current?.setMission(id)} />
      <aside id="explore-help" popover="auto" data-part="help" aria-labelledby="help-title">
        <h2 id="help-title">{t.explore.help.title}</h2>
        <dl>{t.explore.help.keys.map(([key, does]) => <div key={key}><dt><kbd>{key}</kbd></dt><dd>{does}</dd></div>)}</dl>
        <p>{t.explore.help.touch}</p>
        <p>{t.explore.help.goals}</p>
      </aside>
      <section aria-live="polite">{shown && <PlaceCard id={shown} onClose={() => setOpen(false)} />}</section>
      {state === "on" && (
        <menu data-part="tools">
          <li><button type="button" popoverTarget="explore-missions"><Flag aria-hidden="true" /><span>{t.explore.missions.title}</span></button></li>
          <li><button type="button" onClick={() => setPhoto(true)}><Camera aria-hidden="true" /><span>{t.explore.photo.title}</span></button></li>
          <li><button type="button" aria-pressed={sounds} onClick={() => { engineRef.current?.toggleSound(); setSounds(!sounds); }}>{sounds ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}<span>{t.explore.sound}</span></button></li>
        </menu>
      )}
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
