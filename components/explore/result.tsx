"use client";

import { useEffect, useRef } from "react";
import Scores from "@/components/explore/scores";
import { useLanguage } from "@/context/language-context";
import { type Game, timeOf } from "@/lib/explore/scores";

type ResultProps = { game: Game; value: number; onClose: () => void; onAgain: () => void };

/** The end of a game: the result, the form for the list, and one more try. */
export default function Result({ game, value, onClose, onAgain }: ResultProps) {
  const { t } = useLanguage();
  const { race, dance, scores, close } = t.explore;
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;

    dialog?.showModal();

    return () => dialog?.close();
  }, []);

  return (
    <dialog ref={ref} data-part="result" aria-labelledby="result-title" onCancel={onClose}>
      <h2 id="result-title">{game === "race" ? race.title : dance.title}</h2>
      <p>{game === "race" ? timeOf(value) : `${value} ${scores.rounds}`}</p>
      {/* A dance without one good round is not a result. */}
      <Scores game={game} value={value > 0 ? value : undefined} />
      <menu>
        <li><button type="button" data-part="action" data-tone="quiet" onClick={onClose}>{close}</button></li>
        {game === "dance" && <li><button type="button" data-part="action" onClick={onAgain}>{scores.again}</button></li>}
      </menu>
    </dialog>
  );
}
