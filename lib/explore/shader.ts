import { MIDDLE, OPEN_SEA, TILE } from "@/lib/explore/world";

/** Far things melt into the color of the page, like in mist. The colors are already multiplied by the alpha. */
const MIST = /* glsl */ `
uniform vec2 uMist;
vec4 inMist(vec3 color, float far) {
  float clear = 1.0 - smoothstep(uMist.x, uMist.y, far);

  return vec4(color * clear, clear);
}`;

/** Shaders of the map. One face of a block is one instance of a square. */
export const vertexShader = (paints: number) => /* glsl */ `
in vec2 corner;
in uint aSpot;  // x: 10 bits, z: 10 bits, y: 8 bits, side: 3 bits
in vec4 aLook;  // color, light, lamp light, kind
uniform vec3 uPaints[${paints}];
uniform float uTime;
uniform float uGone;  // 1: the blocks of this thing flew away
uniform float uGold;
out vec3 vPaint;
out vec2 vCorner;
out float vLight;
out float vLamp;
out float vFar;
flat out float vSize;
flat out int vGlow;

void main() {
  int side = int(aSpot >> 28u);
  int kind = int(aLook.w + 0.5);
  vec3 cell = vec3(float(aSpot & 1023u), float((aSpot >> 20u) & 255u), float((aSpot >> 10u) & 1023u));
  vSize = float(1 << (kind & 3));
  vGlow = kind & 8;
  vPaint = uPaints[int(aLook.x + 0.5)];
  vLight = aLook.y / 255.0;
  vLamp = aLook.z / 255.0;
  vCorner = corner;
  vec2 c = corner;
  vec3 at = side == 0 ? vec3(c.x, 1.0, 1.0 - c.y)
    : side == 1 ? vec3(c.x, c.y, 1.0)
    : side == 2 ? vec3(0.0, c.y, c.x)
    : side == 3 ? vec3(1.0, c.y, 1.0 - c.x)
    : vec3(1.0 - c.x, c.y, 0.0);
  vec3 place = cell + at * vSize;

  // Water and lava run down. Bands of light move with them.
  if ((kind & 4) != 0) {
    float band = sin(cell.y * 0.7 + cell.z * 0.25 + uTime * ((kind & 8) != 0 ? 1.4 : 7.0) + sin(cell.x * 1.7) * 1.5);
    vPaint = mix(vPaint, vec3(1.0, (kind & 8) != 0 ? 0.85 : 1.0, (kind & 8) != 0 ? 0.35 : 1.0), max(0.0, band) * 0.45);
  }

  // Each block gets small and flies up in its own moment, the high ones first.
  if (uGone > 0.0) {
    float seed = fract(sin(dot(cell, vec3(12.9, 78.2, 37.7))) * 43758.5);
    float gone = clamp(uGone * 2.0 - seed * 0.6 - (1.0 - clamp((cell.y - 16.0) / 24.0, 0.0, 1.0)) * 0.4, 0.0, 1.0);
    vec3 middle = cell + 0.5 * vSize;
    place = middle + (place - middle) * (1.0 - gone) + vec3(sin(seed * 40.0) * 7.0, 12.0 + seed * 22.0, cos(seed * 40.0) * 7.0) * gone * gone;
    vPaint = mix(vPaint, vec3(0.5, 0.96, 1.0), gone);
  }

  vPaint = mix(vPaint, vec3(1.0, 0.78, 0.2) * (0.45 + dot(vPaint, vec3(0.3, 0.5, 0.2))), uGold);

  vec4 seen = modelViewMatrix * vec4(place, 1.0);
  vFar = -seen.z;
  gl_Position = projectionMatrix * seen;
}`;

export const fragmentShader = /* glsl */ `
${MIST}
in vec3 vPaint;
in vec2 vCorner;
in float vLight;
in float vLamp;
in float vFar;
flat in float vSize;
flat in int vGlow;
uniform float uNight;
uniform float uGhost;
out vec4 color;

void main() {
  // A ghost has only every second pixel.
  if (uGhost > 0.5 && mod(floor(gl_FragCoord.x * 0.5) + floor(gl_FragCoord.y * 0.5), 2.0) < 0.5) {
    discard;
  }

  // Rounded edges: a light rim at the top of a face, a dark line between two blocks. Far away they fade.
  vec2 near = min(vCorner, 1.0 - vCorner) * vSize;
  float blur = max(fwidth(near.x), fwidth(near.y));
  float detail = clamp(0.24 / max(blur, 0.001) - 0.5, 0.0, 1.0);
  float seam = 1.0 - smoothstep(0.0, 0.12 + blur, min(near.x, near.y));
  float rim = (1.0 - smoothstep(0.1, 0.26 + blur, near.y)) * step(0.5, vCorner.y);
  float edge = 1.0 + detail * (rim * 0.1 - seam * 0.26);
  vec3 day = vPaint * vLight * 1.24 * mix(vec3(0.84, 0.94, 1.14), vec3(1.05, 1.0, 0.93), smoothstep(0.25, 0.85, vLight));
  vec3 night = vPaint * (vLight * vec3(0.36, 0.47, 0.8) + vLamp * vec3(1.05, 0.78, 0.44));
  vec3 lit = mix(day, night, uNight) * edge;

  if (vGlow != 0) {
    lit = vPaint * mix(1.05, 1.3, uNight) * (1.0 - seam * detail * 0.16);
  }

  color = inMist(lit, vFar);
}`;

/** The sea is one flat square. It draws its own tiles, foam and waves. */
export const seaVertex = /* glsl */ `
out vec2 vPlace;
out float vFar;

void main() {
  vPlace = position.xz;
  vec4 seen = modelViewMatrix * vec4(position, 1.0);
  vFar = -seen.z;
  gl_Position = projectionMatrix * seen;
}`;

export const seaFragment = /* glsl */ `
${MIST}
in vec2 vPlace;
in float vFar;
uniform sampler2D uTiles;
uniform vec2 uSize;
uniform float uTime;
uniform float uNight;
out vec4 color;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

void main() {
  // The tiles start in the open sea, before the map.
  vec2 at = (vPlace + ${OPEN_SEA.toFixed(1)}) / ${TILE.toFixed(1)};
  vec2 tile = floor(at);
  vec2 inside = fract(at);
  bool known = all(greaterThanEqual(tile, vec2(0.0))) && all(lessThan(tile, uSize));
  vec4 data = known ? texelFetch(uTiles, ivec2(tile), 0) : vec4(1.0, 1.0, 0.0, 0.0);
  float grain = hash(tile);
  float swell = sin(tile.x * 0.18 + uTime * 0.9 + sin(tile.y * 0.11) * 2.0) * sin(tile.y * 0.23 - uTime * 0.7);
  // The foam comes and goes on the beach.
  float away = data.r * 25.5 + swell * 0.35 + grain * 0.7;
  vec3 paint = away < 1.1 ? vec3(0.97, 1.0, 0.99)
    : away < 3.4 ? vec3(0.53, 0.94, 0.9)
    : away < 6.6 ? vec3(0.27, 0.86, 0.87)
    : away < 11.0 ? vec3(0.1, 0.74, 0.86)
    : away < 17.0 ? vec3(0.06, 0.6, 0.88)
    : vec3(0.05, 0.5, 0.85);
  // Reefs, and a few sparks of the sun.
  float reef = sin(tile.x * 0.21 + sin(tile.y * 0.13) * 2.0) * sin(tile.y * 0.19 + sin(tile.x * 0.09) * 2.0);
  paint = mix(paint, vec3(0.08, 0.62, 0.72), step(0.72, reef + grain * 0.12) * step(3.4, away) * 0.55);
  float spark = step(0.988, hash(tile + floor(uTime * 1.5 + grain * 7.0))) * step(6.0, away);
  paint = mix(paint, vec3(1.0), spark * 0.5);
  float light = data.g * (1.0 + swell * 0.05) * (0.96 + grain * 0.07);
  vec2 near = min(inside, 1.0 - inside) * 4.0;
  float blur = max(fwidth(at.x), fwidth(at.y)) * 4.0;
  float seam = (1.0 - smoothstep(0.0, 0.14 + blur, min(near.x, near.y))) * clamp(0.5 / max(blur, 0.001) - 0.4, 0.0, 1.0);
  vec3 day = paint * light * 1.05;
  vec3 night = paint * (light * vec3(0.2, 0.3, 0.52) + data.b * vec3(1.05, 0.78, 0.44)) + spark * 0.2;

  color = inMist(mix(day, night, uNight) * (1.0 - seam * 0.12), max(vFar, 0.0));
  // The end of the sea is a soft circle.
  float edge = 1.0 - smoothstep(0.62, 1.0, length((vPlace - vec2(${MIDDLE.x.toFixed(1)}, ${MIDDLE.z.toFixed(1)})) / vec2(1000.0, 900.0)));
  color *= edge;
}`;
