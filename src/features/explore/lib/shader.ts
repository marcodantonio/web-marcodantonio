import { STEEP, THROAT } from '@/features/explore/lib/whirl'
import { MIDDLE, OPEN_SEA, TILE } from '@/features/explore/lib/world'

/** Far things melt into the color of the page, like in mist. The colors are already multiplied by the alpha. */
const MIST = /* glsl */ `
uniform vec2 uMist;
vec4 inMist(vec3 color, float far) {
  float clear = 1.0 - smoothstep(uMist.x, uMist.y, far);

  return vec4(color * clear, clear);
}`

/** The light of the sky on everything: a red evening, gray rain, a lightning, and the glow of the volcano. */
const SKY = /* glsl */ `
uniform float uDusk;
uniform float uRain;
uniform float uFlash;
uniform float uEmber;
vec3 inSky(vec3 lit) {
  lit = mix(lit, lit * vec3(1.14, 0.8, 0.68) + vec3(0.06, 0.0, 0.03), uDusk * 0.85);
  lit = mix(lit, lit * vec3(1.28, 0.74, 0.62) + vec3(0.03, 0.0, 0.0), uEmber * 0.55);
  lit = mix(lit, dot(lit, vec3(0.3, 0.55, 0.15)) * vec3(0.72, 0.82, 0.95), uRain * 0.5) * (1.0 - uRain * 0.1);

  return lit * (1.0 + uFlash * 0.5) + vec3(0.16, 0.2, 0.3) * uFlash;
}`

/** Shaders of the map. One face of a block is one instance of a square. */
export const vertexShader = (paints: number) => /* glsl */ `
in vec2 corner;
in uint aSpot;  // x: 10 bits, z: 10 bits, y: 8 bits, side: 3 bits
in vec4 aLook;  // color, light, lamp light, kind
uniform vec3 uPaints[${paints}];
uniform float uTime;
uniform float uGone;  // 1: the blocks of this thing flew away
uniform float uGold;
uniform float uHue;  // turns the strong colors, so each visitor has other clothes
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

  if (uHue > 0.0) {
    float strong = smoothstep(0.45, 0.65, max(vPaint.r, max(vPaint.g, vPaint.b)) - min(vPaint.r, min(vPaint.g, vPaint.b)));
    vec3 axis = vec3(0.57735);
    vec3 other = vPaint * cos(uHue) + cross(axis, vPaint) * sin(uHue) + axis * dot(axis, vPaint) * (1.0 - cos(uHue));
    vPaint = mix(vPaint, clamp(other, 0.0, 1.0), strong);
  }

  vPaint = mix(vPaint, vec3(1.0, 0.78, 0.2) * (0.45 + dot(vPaint, vec3(0.3, 0.5, 0.2))), uGold);

  vec4 seen = modelViewMatrix * vec4(place, 1.0);
  vFar = -seen.z;
  gl_Position = projectionMatrix * seen;
}`

export const fragmentShader = /* glsl */ `
${MIST}
${SKY}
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

  color = inMist(inSky(lit), vFar);
}`

/** The arms of the funnel. They turn, and the water goes to the middle with them. 1 is foam. */
const ARMS = /* glsl */ `
float armsAt(vec2 from, float time) {
  float far = length(from);
  float turned = atan(from.y, from.x);
  float wide = sin(turned * 3.0 - log(far + 1.0) * 6.0 - time * 1.5);
  float thin = sin(turned * 7.0 - log(far + 1.0) * 9.0 - time * 2.6);

  return clamp(max(wide * 1.3 - 0.45, thin * 0.9 - 0.45), 0.0, 1.0);
}`

/** One block of water in the funnel. Its top follows the slope and the arms. */
export const funnelVertex = /* glsl */ `
${ARMS}
in vec2 aTile;  // meters from the middle of the funnel
uniform vec4 uWhirl;
uniform float uTime;
out vec2 vCorner;
out float vDeep;
out float vFoam;
out float vFar;
out float vShade;
flat out vec2 vTile;

void main() {
  float far = length(aTile);
  float inside = max(0.0, 1.0 - far / uWhirl.z);
  float high = -uWhirl.w * (${(1 - THROAT.part).toFixed(3)} * pow(inside, ${STEEP.toFixed(2)}) + ${THROAT.part.toFixed(3)} * exp(-pow(far / ${THROAT.wide.toFixed(2)}, 2.0)));
  vFoam = armsAt(aTile, uTime);
  high += vFoam * min(1.0, inside * 4.0) * 0.9;
  high = floor(high / 0.4 + 0.5) * 0.4;
  vDeep = clamp(-high / uWhirl.w, 0.0, 1.0);
  vTile = aTile;
  // The top of a block is light, and its sides are darker.
  vShade = normal.y > 0.5 ? 1.0 : 0.8 + normal.x * 0.08;
  vCorner = uv;
  vec4 seen = modelViewMatrix * vec4(uWhirl.x + aTile.x + position.x, high + position.y - 0.03, uWhirl.y + aTile.y + position.z, 1.0);
  vFar = -seen.z;
  gl_Position = projectionMatrix * seen;
}`

export const funnelFragment = /* glsl */ `
${MIST}
${SKY}
in vec2 vCorner;
in float vDeep;
in float vFoam;
in float vFar;
in float vShade;
flat in vec2 vTile;
uniform float uNight;
out vec4 color;

void main() {
  float grain = fract(sin(dot(floor(vTile), vec2(127.1, 311.7))) * 43758.5453);
  // Light water at the rim, and night in the throat.
  vec3 paint = mix(vec3(0.05, 0.5, 0.85), vec3(0.02, 0.3, 0.68), smoothstep(0.0, 0.35, vDeep));
  paint = mix(paint, vec3(0.02, 0.08, 0.3), smoothstep(0.35, 0.95, vDeep));
  paint = mix(paint, mix(vec3(0.93, 1.0, 1.0), vec3(0.3, 0.88, 0.96), smoothstep(0.1, 0.7, vDeep)), vFoam * (0.95 - vDeep * 0.25));
  vec2 near = min(vCorner, 1.0 - vCorner) * 4.0;
  float blur = max(fwidth(near.x), fwidth(near.y));
  float seam = (1.0 - smoothstep(0.0, 0.14 + blur, min(near.x, near.y))) * clamp(0.5 / max(blur, 0.001) - 0.4, 0.0, 1.0);
  vec3 day = paint * vShade * (0.95 + grain * 0.09);
  vec3 night = paint * vShade * (vec3(0.22, 0.32, 0.55) + vFoam * 0.4);

  color = inMist(inSky(mix(day, night, uNight)) * (1.0 - seam * 0.14), vFar);
}`

/** The sea is one flat square. It draws its own tiles, foam and waves. */
export const seaVertex = /* glsl */ `
out vec2 vPlace;
out float vFar;

void main() {
  vPlace = position.xz;
  vec4 seen = modelViewMatrix * vec4(position, 1.0);
  vFar = -seen.z;
  gl_Position = projectionMatrix * seen;
}`

export const seaFragment = /* glsl */ `
${MIST}
${SKY}
${ARMS}
uniform vec4 uWhirl;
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
  // The funnel has its own blocks.
  vec2 hole = (tile + 0.5) * ${TILE.toFixed(1)} - ${OPEN_SEA.toFixed(1)} - uWhirl.xy;

  if (length(hole) < uWhirl.z) {
    discard;
  }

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
  // The rain makes many more of them, and the wind makes white tops.
  float spark = step(0.988 - uRain * 0.06, hash(tile + floor(uTime * (1.5 + uRain * 5.0) + grain * 7.0))) * step(6.0, away);
  float top = sin(tile.x * 0.31 + uTime * 2.1 + sin(tile.y * 0.2) * 2.0) * sin(tile.y * 0.27 - uTime * 1.6 + sin(tile.x * 0.07) * 3.0);
  paint = mix(paint, vec3(1.0), spark * 0.5);
  paint = mix(paint, vec3(0.9, 0.97, 1.0), smoothstep(0.62, 0.95, top + grain * 0.1) * uRain * step(6.0, away) * 0.55);
  // The arms start outside the funnel.
  paint = mix(paint, vec3(0.93, 1.0, 1.0), armsAt(hole, uTime) * (1.0 - smoothstep(1.0, 1.55, length(hole) / uWhirl.z)));
  float light = data.g * (1.0 + swell * 0.05) * (0.96 + grain * 0.07);
  vec2 near = min(inside, 1.0 - inside) * 4.0;
  float blur = max(fwidth(at.x), fwidth(at.y)) * 4.0;
  float seam = (1.0 - smoothstep(0.0, 0.14 + blur, min(near.x, near.y))) * clamp(0.5 / max(blur, 0.001) - 0.4, 0.0, 1.0);
  vec3 day = paint * light * 1.05;
  vec3 night = paint * (light * vec3(0.2, 0.3, 0.52) + data.b * vec3(1.05, 0.78, 0.44)) + spark * 0.2;

  color = inMist(inSky(mix(day, night, uNight)) * (1.0 - seam * 0.12), max(vFar, 0.0));
  // The end of the sea is a soft circle.
  float edge = 1.0 - smoothstep(0.62, 1.0, length((vPlace - vec2(${MIDDLE.x.toFixed(1)}, ${MIDDLE.z.toFixed(1)})) / vec2(1000.0, 900.0)));
  color *= edge;
}`

/** The rain: thin blocks that fall in a box around the view. A drop that leaves the box comes back at the other side. */
export const rainVertex = /* glsl */ `
in vec3 aDrop;
uniform float uTime;
uniform vec4 uBox;  // middle and width

void main() {
  vec3 box = uBox.w * vec3(1.0, 0.8, 1.0);
  vec3 fall = aDrop * box + vec3(uTime * 0.14, -uTime * (0.9 + aDrop.x * 0.3), 0.0) * uBox.w;
  vec3 place = mod(fall - uBox.xyz, box) - 0.5 * box + uBox.xyz;
  vec3 shape = position * vec3(0.0011, 0.026, 0.0011) * uBox.w;

  shape.x -= shape.y * 0.15;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(place + shape, 1.0);
}`

export const rainFragment = /* glsl */ `
uniform float uNight;
out vec4 color;

void main() {
  color = vec4(mix(vec3(0.93, 0.98, 1.0), vec3(0.5, 0.65, 0.9), uNight), 0.55);
}`
