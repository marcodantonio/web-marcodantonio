"use client";

import type { ReactNode } from "react";
import { useLanguage } from "@/context/language-context";
import type { Hud as HudState } from "@/lib/explore/engine";
import { timeOf } from "@/lib/explore/scores";

type HudProps = { hud: HudState; onAct: () => void };

/** What the visitor needs during the game: a hint or the running game, and the button for the thing that is near. */
export default function Hud({ hud: { action, ride, moved, game, quest }, onAct }: HudProps) {
  const { t } = useLanguage();
  const { hints, race, dance, actions, missions } = t.explore;
  let panel: ReactNode = null;

  if (game?.kind === "race") {
    panel = game.count > 0
      ? <strong data-part="count" key={game.count}>{game.count}</strong>
      : <><strong>{game.ms < 1200 ? race.go : timeOf(game.ms)}</strong><span>{race.lap} {game.lap}/{game.laps}</span>{game.best !== null && <span>{race.best} {timeOf(game.best)}</span>}</>;
  } else if (game?.kind === "dance") {
    panel = game.tint
      ? <><strong data-tint={game.tint}>{dance.stand} {dance.tints[game.tint]}</strong><progress value={game.left} aria-hidden="true" /><span>{dance.round} {game.round + 1}</span></>
      : <strong>{game.round ? dance.well : dance.ready}</strong>;
  } else if (quest) {
    panel = <><strong>{quest.step + 1}/{quest.of}</strong><span>{missions.items[quest.id].steps[quest.step]}</span><small>{quest.far} m</small></>;
  } else if (ride === "boat" || ride === "car") {
    panel = <span>{hints[ride]}</span>;
  } else if (!moved) {
    panel = <><span data-for="keys">{hints.keys}</span><span data-for="touch">{hints.touch}</span></>;
  }

  return (
    <>
      <p data-part="panel" data-game={game?.kind} data-quest={(!game && quest) ? "" : undefined} hidden={!panel}>{panel}</p>
      {action && <button type="button" data-part="act" onClick={onAct}><kbd aria-hidden="true">E</kbd>{actions[action]}</button>}
    </>
  );
}
