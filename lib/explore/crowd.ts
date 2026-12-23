import * as THREE from "three";
import { createFigure } from "@/lib/explore/figure";
import { newLook, type Scene } from "@/lib/explore/scene";
import { CROWD_PATH, KINDS, MOST, type News, PACE, type Step } from "@/lib/explore/steps";
import { CELL } from "@/lib/explore/world";

/** Seconds before a new try after the connection ended. Each try waits longer. */
const [AGAIN, LONGEST] = [4, 120];
/** Meters: a longer step is a quick trip, so nobody sees it. */
const JUMP = 45;
/** Meters from the ground to the feet on the board, and in the boat. */
const [BOARD, DECK] = [0.65, 0.5];

export type Me = { x: number; y: number; z: number; turn: number; kind: (typeof KINDS)[number]; waves: boolean };
type Other = { step: Step; x: number; y: number; z: number; turn: number; stride: number; moving: number };

const round = (value: number) => Math.round(value * 100) / 100;
const nearTurn = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** The other visitors who are on the map now. The page sends only the place, and only when somebody else is here. */
export function createCrowd(scene: Scene) {
  const others = new Map<string, Other>();
  /** Bodies for the most visitors. Each one has other colors. */
  const slots = Array.from({ length: MOST - 1 }, (_, i) => {
    const look = newLook();

    look.uHue.value = 0.7 + (i * 2.4) % 5;

    return { set: createFigure(scene, look), boat: scene.flock("boat", 1, look), car: scene.flock("car", 1, look), board: scene.flock("board", 1, look), id: "" };
  });
  const [feet, body, euler] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Euler()];
  let socket: WebSocket | null = null;
  let wait = 0;
  let pause = AGAIN;
  let sent = { text: "", at: 0 };
  let over = false;

  function connect() {
    const line = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${CROWD_PATH}`);

    socket = line;
    line.addEventListener("open", () => {
      pause = AGAIN;
      sent = { text: "", at: 0 };
    });
    line.addEventListener("message", ({ data }) => {
      const [id, step]: News = JSON.parse(data);
      const other = others.get(id);

      if (!step) {
        others.delete(id);
      } else if (other) {
        other.step = step;
      } else {
        others.set(id, { step, x: step[0], y: step[1], z: step[2], turn: step[3], stride: 0, moving: 0 });
      }
    });
    line.addEventListener("close", () => {
      others.clear();
      socket = null;
      wait = pause;
      pause = Math.min(LONGEST, pause * 2);
    });
  }

  /** Alone, one sign in a while is enough: the server sleeps, and the visitor stays on its list. */
  function send(now: number, { x, y, z, turn, kind, waves }: Me) {
    if (socket?.readyState !== WebSocket.OPEN) {
      return;
    }

    const text = JSON.stringify([round(x), round(y), round(z), round(nearTurn(turn)), KINDS.indexOf(kind), Number(waves)] satisfies Step);
    const since = now - sent.at;

    if (!sent.at || since > PACE.alive || (others.size && since > PACE.step && text !== sent.text)) {
      socket.send(text);
      sent = { text, at: now };
    }
  }

  function move(other: Other, seconds: number) {
    const [x, y, z, turn] = other.step;
    const far = Math.hypot(x - other.x, z - other.z);
    const part = far > JUMP ? 1 : 1 - Math.exp(-seconds * 8);
    const before = [other.x, other.z];

    other.x += (x - other.x) * part;
    other.y += (y - other.y) * part;
    other.z += (z - other.z) * part;
    other.turn += nearTurn(turn - other.turn) * part;
    const moved = far > JUMP ? 0 : Math.hypot(other.x - before[0], other.z - before[1]);

    other.stride += moved * 1.7;
    other.moving += (Number(moved > seconds * 0.6) - other.moving) * Math.min(1, seconds * 10);
  }

  function draw(slot: (typeof slots)[number], other: Other | undefined, time: number) {
    const kind = other ? KINDS[other.step[4]] : "away";
    const { x, y, z, turn, stride, moving } = other ?? { x: 0, y: 0, z: 0, turn: 0, stride: 0, moving: 0 };
    const rides = kind === "board";
    const pose = { x, z, turn };

    slot.boat({ ...pose, y: y - DECK + Math.sin(time * 1.6) * 0.07, cell: kind === "boat" ? CELL : 0 });
    slot.car({ ...pose, y, cell: kind === "car" ? CELL * 0.8 : 0 });
    slot.board({ ...pose, y: y + 0.38, cell: rides ? 0.09 : 0 });
    body.setFromEuler(euler.set(kind === "air" ? time * 7 : rides ? 0.2 : 0, turn + (rides ? 1.2 : 0), 0, "YXZ"));
    slot.set(feet.set(x, y + (rides ? BOARD : Math.abs(Math.cos(stride)) * 0.1 * moving), z), body, {
      swing: kind === "foot" ? Math.sin(stride) * 0.8 * moving : 0, legs: rides ? 0.42 : 0, armL: rides ? 1.05 : 0, armR: rides ? 1.05 : 0,
      waves: other?.step[5] ?? 0, time, hidden: kind === "away" || kind === "car",
    });
  }

  return {
    /** Visitors on the map, with this one. */
    get size() {
      return others.size + 1;
    },
    update(seconds: number, time: number, me: Me) {
      // The server of the development has no live connection.
      if (!socket && !over && process.env.NODE_ENV === "production" && (wait -= seconds) < 0) {
        connect();
      }

      send(performance.now(), me);
      others.forEach((other) => move(other, seconds));

      for (const slot of slots) {
        if (!others.has(slot.id)) {
          slot.id = [...others.keys()].find((id) => !slots.some((busy) => busy.id === id)) ?? "";
        }

        draw(slot, others.get(slot.id), time);
      }
    },
    dispose() {
      over = true;
      socket?.close();
    },
  };
}
