"use client";

import { Check } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { type MissionId, MISSIONS } from "@/lib/explore/missions";

type MissionsProps = { now: MissionId | null; done: MissionId[]; onPick: (id: MissionId | null) => void };

/** The list of the missions. A click starts one, and the list closes. */
export default function Missions({ now, done, onPick }: MissionsProps) {
  const { t } = useLanguage();
  const { title, intro, stop, again, done: finished, items } = t.explore.missions;

  return (
    <aside id="explore-missions" popover="auto" data-part="help" aria-labelledby="missions-title">
      <h2 id="missions-title">{title}</h2>
      <p>{intro}</p>
      <ol>
        {MISSIONS.map((id, i) => (
          <li key={id}>
            <button type="button" popoverTarget="explore-missions" popoverTargetAction="hide" aria-current={now === id || undefined} onClick={() => onPick(id)}>
              <strong>{items[id].name}</strong>
              <span>{t.projects.items[i].title}</span>
              {done.includes(id) && <small><Check aria-hidden="true" />{finished}. {again}</small>}
            </button>
          </li>
        ))}
      </ol>
      {now && <button type="button" data-part="action" data-tone="quiet" popoverTarget="explore-missions" popoverTargetAction="hide" onClick={() => onPick(null)}>{stop}</button>}
    </aside>
  );
}
