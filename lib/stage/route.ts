/** Seconds of a direct change between two far chapters. */
const LEAP = 1.9;

/**
 * The way from one shape to another. Neighbors follow the scroll. A far chapter
 * is one direct change, so the shapes between them never mix.
 */
export function createRoute(start: number) {
  let at = start;
  let goal = start;
  let leap = 0;

  return {
    /** Position in the shape sequence. During a leap it stays where the leap began. */
    get at() {
      return at;
    },
    get goal() {
      return goal;
    },
    /** 0 when there is no leap, then up to 1. */
    get leap() {
      return leap;
    },
    /** True when the body shows this chapter and nothing is in flight. */
    rests(chapter: number, slack = 0.07) {
      return !leap && Math.abs(at - chapter) < slack;
    },
    update(delta: number, target: number) {
      if (leap) {
        // A visitor who changes their mind at the start gets the new chapter at once.
        if (leap < 0.12) {
          goal = Math.round(target);
        }

        leap += delta / LEAP;

        if (leap >= 1) {
          at = goal;
          leap = 0;
        }
      } else if (Math.abs(target - at) > 1.25) {
        goal = Math.round(target);
        leap = 0.0001;
      } else {
        at += (target - at) * (1 - Math.exp(-6 * delta));
      }
    },
    set(value: number) {
      at = goal = value;
      leap = 0;
    },
  };
}
