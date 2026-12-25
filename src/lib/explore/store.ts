/** What the browser remembers about the game. It never goes to the server. A browser can refuse to save. */
const nameOf = (key: string) => `explore-${key}`;

export function load<Value>(key: string, other: Value): Value {
  try {
    return (JSON.parse(localStorage.getItem(nameOf(key)) ?? "null") as Value | null) ?? other;
  } catch {
    return other;
  }
}

export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(nameOf(key), JSON.stringify(value));
  } catch {
    // The game goes on without a memory.
  }
}
