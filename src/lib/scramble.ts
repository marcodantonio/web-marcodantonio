const SIGNS = Array.from("0123456789ABCDEFGHKLMNPRSTUVXYZabcdefhkmnorstuvxz<>[]{}/\\|=+*#$%&;:!?ijl");

/** Replaces each letter with a sign of about the same width, so lines do not move. */
export function scramble(text: string, width: (letter: string) => number, random: () => number): string {
  let debt = 0;

  return Array.from(text, (letter) => {
    if (/\s/.test(letter)) {
      return letter;
    }

    const want = width(letter) + debt;
    const near = SIGNS.map((sign) => ({ sign, gap: Math.abs(width(sign) - want) })).sort((a, b) => a.gap - b.gap);
    // Few signs are very narrow or very wide, so take only those close to the best one.
    const close = near.slice(0, 7).filter(({ gap }) => gap <= near[0].gap + Math.abs(want) * 0.15);
    const { sign } = close[Math.floor(random() * close.length)];

    debt = want - width(sign);

    return sign;
  }).join("");
}
