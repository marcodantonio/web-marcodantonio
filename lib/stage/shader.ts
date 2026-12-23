/** Vertex code shared by the lit material and its shadow pass. */
export const BLOCK_VERTEX = /* glsl */ `
attribute vec4 aSeed;
// Track on the timeline, skill category and skill of the block.
attribute vec3 aPart;
attribute vec3 aPhoto;
uniform sampler2D uShapes, uKinds;
// Two project worlds: the one on screen and the one that replaces it.
uniform vec4 uAgents[64];
uniform vec3 uToys[16];
uniform vec2 uWorld;
uniform float uFly;
// The time gate, and which tracks run at that time.
uniform float uNow, uUnit;
// 1 when a click fixed the gate.
uniform float uHold;
// Gold wave after five coins: place and age in seconds.
uniform vec3 uGold;
uniform float uLive[7];
// The skill in focus turns around its own center.
uniform vec3 uPivot;
// The last click: place, age in seconds, and the chapter that felt it.
uniform vec3 uTap;
uniform float uTapOn;
// The sash has two color sets. A click turns the tiles from x to y.
uniform vec2 uShore;
uniform vec3 uSunset[6];
// Place of the volcano on the planet.
uniform vec3 uVent;
// Height of the ground under the last word.
uniform float uFloor;
uniform float uGoal, uLeap;
// A random event: how far it is, and a seed that decides where and how.
uniform vec2 uMoment;
uniform vec3 uFlight, uMood;
uniform vec3 uPaints[42];
uniform int uSide;
uniform float uProgress, uTime, uIntro, uPulse, uGroup, uWind;
uniform float uSkill, uSkillLift, uSwap, uStir, uBusy;
uniform vec2 uView;
uniform vec3 uPointer;
uniform vec3 uCenters[7];
uniform vec3 uTurns[7];
varying vec3 vPaint, vGlow;
varying vec2 vWorld;
vec3 gPlace; mat3 gTurn; vec3 gSize;

mat3 turnX(float a){ float c=cos(a), s=sin(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }
mat3 turnY(float a){ float c=cos(a), s=sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }
mat3 turnZ(float a){ float c=cos(a), s=sin(a); return mat3(c,s,0., -s,c,0., 0.,0.,1.); }

vec3 paint(int f, float kind){ return uPaints[f * 6 + int(kind + .5)]; }

const vec3 DATA = vec3(.1, .95, 1.);

/** One block of a project world. Blocks of an agent travel with it. */
void worldAt(int slot, float world, out vec3 p, out mat3 r, out vec3 s, out vec3 c, out vec3 g){
  int id = gl_InstanceID;
  int row = world < .5 ? 1 : 5 + int(world + .5);
  ivec2 cell = ivec2(id % uSide, row * uSide + id / uSide);
  vec4 d = texelFetch(uShapes, cell, 0);
  vec2 k = texelFetch(uKinds, cell, 0).rg;
  int at = (slot * 16 + int(k.g + .5)) * 2;
  vec4 a = uAgents[at], b = uAgents[at + 1];
  r = turnY(b.x) * turnZ(b.z);
  p = a.xyz + r * (d.xyz * a.w);
  s = vec3(d.w * a.w);
  c = uToys[int(k.r + .5)];
  g = c * b.y;
  // The hardware under the ground.
  float below = step(k.g, .5) * step(1.5, k.r) * step(k.r, 3.5) * step(d.y, -d.w * 1.2);
  g += mix(DATA, vec3(1., .75, .15), step(.75, aSeed.z)) * below * step(.86, aSeed.y) * (.3 + .7 * step(.5, fract(uTime * (.3 + aSeed.x) + aSeed.w * 5.)));
}

/** The pointer and the last click. Each chapter answers in its own way. */
void feel(int f, inout vec3 p, inout mat3 r, inout vec3 s, inout vec3 c, inout vec3 g){
  vec2 gap = p.xy - uPointer.xy;
  float d = length(gap);
  float near = exp(-d * d / 2.2) * uPointer.z;
  float t = abs(uTapOn - float(f)) < .5 ? uTap.z : 60.;
  vec2 off = p.xy - uTap.xy;
  float far = length(off);
  if (f == 0) {
    // A hand in the water leaves a hollow with foam.
    p.z -= near * 1.5; p.y -= near * .35;
    c = mix(c, paint(0, 2.), near * .65);
  } else if (f == 1) {
    // A lens lifts the dots under the pointer.
    p.z += near * .8;
    g += DATA * exp(-pow((d - 1.25) * 5., 2.)) * uPointer.z * .35;
  } else if (f == 3) {
    // Tracks are strings. A click plucks them and the wave runs both ways in time.
    if (aPart.x < 4.5 && t < 2.4) {
      float front = abs(off.x) - t * 8.;
      p.y += sin(front * 3.) * exp(-front * front * .5) * .5 * exp(-t * 1.1) * uUnit;
      g += c * exp(-front * front * 2.) * (1. - t / 2.4) * .7;
    }
  } else if (f == 4) {
    // Keys: blocks near a click go down and spring back.
    if (t < 1.4) p.z -= exp(-far * far / 5.) * sin(t * 11.) * exp(-t * 3.4) * 1.6;
  } else if (f == 5) {
    // The pointer is a moon: it lifts a tide.
    p += normalize(p - uCenters[5]) * near * .75;
  } else if (f == 6) {
    // Letters stick to the pointer like a magnet. A click blows them up. They fall, lie on the
    // ground for some seconds, and slowly climb back into the word.
    vec3 home = texelFetch(uShapes, ivec2(gl_InstanceID % uSide, 5 * uSide + gl_InstanceID / uSide), 0).xyz + uCenters[6];
    vec2 from = home.xy - uTap.xy;
    float reach = length(from);
    float u = t - reach * .03;
    float back = smoothstep(0., 1., (t - 6. - aSeed.x * 1.6) / 3.2);
    float loose = step(0., u) * (1. - back);
    p.xy -= gap * near * .55 * (1. - loose); p.z += near * 1.2 * (1. - loose);
    r = r * turnX(near * gap.y * (1. - loose)) * turnY(near * gap.x * (1. - loose));
    if (u > 0. && back < 1.) {
      const float G = 13.;
      float ground = uFloor + aSeed.x * aSeed.x * .5;
      vec3 v = vec3(from / max(reach, .001) * (1. + aSeed.y * 3.6), (aSeed.z - .4) * 2.);
      v.x += (aSeed.w - .5) * 3.;
      v.y = v.y * .8 + 2.5 + aSeed.w * 5.;
      float hit = sqrt(v.y * v.y + 2. * G * max(.1, home.y - ground));
      float land = (v.y + hit) / G;
      // One small bounce, then rest.
      float hop = hit * .28;
      float after = clamp(u - land, 0., 2. * hop / G);
      vec3 q = mix(p, home, smoothstep(0., .3, u));
      q.xz += v.xz * (min(u, land) + after * .4);
      q.y = u < land ? q.y + v.y * u - .5 * G * u * u : ground + hop * after - .5 * G * after * after;
      q.x = clamp(q.x, -.5 * uView.x + aSeed.y, .5 * uView.x - aSeed.y);
      float down = step(land, u);
      // The pointer digs in the pile.
      vec2 dig = q.xy - uPointer.xy;
      q.y += exp(-dot(dig, dig) / 1.4) * uPointer.z * (.3 + aSeed.w) * down;
      float fly = min(u / land, 1.);
      p = mix(q, p, back) + vec3(aSeed.y - .5, .4, aSeed.z) * sin(back * 3.14159) * 1.6;
      r = turnY(fly * aSeed.y * 6.28318 * (1. - back)) * r * turnX((fly + back) * 6.28318) * turnZ(fly * 6.28318);
      c = mix(c, uToys[int(aSeed.w * 9.)], smoothstep(0., .25, u) * (1. - back) * .7);
    }
  }
}

/** g is the light a block gives off: data that runs through the scene. */
void shapeAt(int f, out vec3 p, out mat3 r, out vec3 s, out vec3 c, out vec3 g){
  g = vec3(0.);
  int id = gl_InstanceID;
  float hush = sin(uMoment.x * 3.14159);
  if (f == 0) {
    // A sash in motion: a long strip that twists along its own axis.
    float cols = float(uSide * 2), rows = float(uSide / 2);
    float u = (float(id % (uSide * 2)) + .5) / cols;
    float v = (float(id / (uSide * 2)) + .5) / rows - .5;
    float a = u * (5.4 + uMood.x * 1.6) - uTime * .32 + sin(uTime * .21 + u * 3.) * .7;
    float w = uView.y * .5 * (.55 + .45 * sin(u * 3.1416));
    float lift = sin(u * (4.2 + uMood.y) + uTime * .38) * uView.y * (.13 + uMood.z * .05);
    // Now and then a breaker rolls along the shore.
    float crest = exp(-pow((u - mix(-.2, 1.2, uMoment.y > .5 ? uMoment.x : 1. - uMoment.x)) * 9., 2.)) * hush;
    lift += crest * uView.y * .12;
    a += crest * 1.3;
    p = vec3((u - .5) * uView.x * 1.3, lift + cos(a) * v * w, sin(a) * v * w + cos(u * 3. - uTime * .27) * 1.6);
    r = turnX(a - 1.5708) * turnZ(.12 * sin(u * 9. + uTime));
    s = vec3(uView.x * 1.3 / cols * .9);
    // Bands of a shore: coral, deep water, lagoon, a moving line of foam, sand.
    float shore = -.2 + .05 * sin(u * 22. - uTime * 1.1) + .03 * sin(u * 51. + uTime * .7);
    float grain = (aSeed.y - .5) * .07;
    float band = v < shore - .05 ? 3. : v < shore + .02 ? 2. : v + grain < .06 ? 1. : v + grain < .36 ? 0. : v + grain < .43 ? 5. : 4.;
    // A click turns the tiles one after the other. Day becomes sunset, and the next click brings the day back.
    float turned = abs(uTapOn) < .5 ? smoothstep(0., 1., (uTap.z * 13. - distance(p.xy + uCenters[0].xy, uTap.xy)) / 3.4) : 1.;
    c = mix(paint(0, band), uSunset[int(band + .5)], mix(uShore.x, uShore.y, step(.5, turned)));
    r = r * turnX(turned * 3.14159);
    s *= 1. - .4 * sin(turned * 3.14159);
    // Packets run along some rows, like traffic on a cable.
    float lane = fract(sin(floor((v + .5) * rows) * 78.23) * 437.5);
    float head = fract(u * 1.3 - uTime * (.16 + lane * .2) + lane * 7.);
    g = DATA * pow(head, 26.) * step(.62, lane) * 1.5;
  } else {
    vec4 d = texelFetch(uShapes, ivec2(id % uSide, (f - 1) * uSide + id / uSide), 0);
    p = d.xyz; s = vec3(d.w);
    float kind = texelFetch(uKinds, ivec2(id % uSide, (f - 1) * uSide + id / uSide), 0).r;
    c = kind > 5.5 ? aPhoto : paint(f, kind);
    mat3 facing = turnX(uTurns[f].x) * turnY(uTurns[f].y);
    r = facing;
    float burst = sin(uSwap * 3.14159);
    if (f == 1) {
      if (kind > 5.5) {
        // Pillars, so the slopes of the face have no gaps.
        s.z *= 7.;
        p.z -= s.x * 3.;
        // A scan reads the face from top to bottom.
        g = DATA * exp(-pow((p.y - 5. + mod(uTime * 2.2, 14.)) * 5., 2.)) * .9;
        // Now and then a breath of depth runs over the face, from the ears to the nose.
        float ripple = exp(-pow((length(p.xy) - (1. - uMoment.x) * 5.) * 1.6, 2.)) * hush;
        p.z += ripple * .55;
        g += DATA * ripple * .1;
        // A click cuts the head into slices. Each one turns around, and its neighbors turn the other way.
        float t = abs(uTapOn - 1.) < .5 ? uTap.z : 60.;
        float cut = floor(d.y * 1.7);
        float slice = smoothstep(0., 1., (t - abs(cut / 1.7 - uTap.y + uCenters[1].y) * .15) / 1.25);
        mat3 around = turnY(slice * 6.28318 * (mod(cut, 2.) < .5 ? 1. : -1.));
        p = around * p;
        r = r * around;
        g += DATA * sin(slice * 3.14159) * step(.86, fract(d.y * 1.7)) * .8;
      } else {
        // Sun rays turn slowly behind the head.
        p = turnZ(uTime * .12) * p;
        r = r * turnZ(uTime * .12 + atan(d.y, d.x));
        s *= .8 + .3 * sin(length(p.xy) * 3. - uTime * 2.);
      }
    } else if (f == 2) {
      worldAt(0, uWorld.x, p, r, s, c, g);
      if (uFly > 0.) {
        vec3 pb, sb, cb, gb; mat3 rb;
        worldAt(1, uWorld.y, pb, rb, sb, cb, gb);
        float t = smoothstep(aSeed.x * .45, .55 + aSeed.x * .45, uFly);
        float arc = sin(t * 3.14159);
        p = mix(p, pb, t) + (aSeed.yzw - .5) * arc * vec3(9., 8., 7.);
        s = mix(s, sb, t) * (1. - arc * .4); c = mix(c, cb, t); g = mix(g, gb, t) + DATA * arc * step(.85, aSeed.w);
        r = t < .5 ? r : rb;
        r = r * turnZ(t * 6.28318) * turnX(arc * aSeed.y * 3.);
      }
      p.y += sin(uTime * .7) * .12;
      r = facing * r;
    } else if (f == 3) {
      int track = int(aPart.x + .5);
      float live = uLive[track];
      if (track == 5) {
        // The gate stands at the present time of the scroll.
        p.x = uNow; s *= mix(.85 + .3 * sin(uTime * 3. - d.y * 4. / uUnit), 1.7, uHold);
        g = mix(DATA, vec3(1., .75, .15), uHold) * (.7 + .3 * sin(uTime * 4. - d.y * 5. / uUnit));
      } else {
        // What has not happened yet is a trace of small blocks. The gate builds it.
        float built = smoothstep(.35, -.25, (d.x - uNow) / uUnit + (aSeed.x - .5) * .7);
        float arrive = sin(built * 3.14159);
        s *= mix(track == 6 ? .5 : .3, 1., built);
        p.y += live * .3 * uUnit * built + arrive * (.4 + aSeed.y * 1.4) * uUnit;
        r = r * turnX(arrive * 3. * aSeed.z);
        if (track == 6) {
          c = mix(paint(3, 3.), paint(3, 5.), built);
          g = paint(3, 5.) * arrive;
        } else {
          c = mix(mix(c, vec3(.55, .6, .72), .6), c * mix(.72, 1.12, live), built);
          // Data runs inside the tracks that are active, and lamps blink under them.
          float lamp = step(1.5, kind) * step(kind, 3.5) * step(.78, aSeed.y);
          float run = pow(fract(d.x * .22 / uUnit - uTime * .55 + float(track) * .37), 18.) * step(kind, 1.5);
          g = (DATA * run * .8 + mix(DATA, vec3(1., .3, .6), step(.8, aSeed.z)) * lamp * (.3 + .7 * step(.45, fract(uTime * (.35 + live) + aSeed.w * 5.)))) * built * (.35 + .65 * live);
          // Now and then a track shivers from one end to the other.
          float mineNow = 1. - step(.5, abs(aPart.x - floor(uMoment.y * 5.)));
          p.y += exp(-pow(d.x / uUnit - mix(-9., 9., uMoment.x), 2.) * .8) * hush * mineNow * .5 * uUnit * built;
        }
      }
    } else if (f == 4) {
      float on = 1. - smoothstep(0., .6, abs(aPart.y - uGroup));
      float own = (1. - step(.5, abs(aPart.z - uSkill))) * uSkillLift;
      float work = step(aPart.z, 98.);
      // One part at a time gets a small job.
      float busy = work * (1. - step(.5, abs(aPart.z - floor(uMoment.y * 46.)))) * hush;
      float net = 1. - step(.5, abs(aPart.y - 2.));
      float tap = uTapOn > 3.5 && uTapOn < 4.5 ? smoothstep(0., .9, uTap.z) * 6.28318 * step(uTap.z, .9) : 0.;
      mat3 spin = turnY(tap * step(.01, own));
      p = uPivot * own + spin * (p - uPivot * own) * (1. + own * .3);
      r = r * spin;
      s *= 1. + own * .3;
      p.y += on * .3 + busy * .3 + sin(uTime * .8 + aPart.y * 1.7) * .06;
      p.z += on * .5 + own * 1.6 + busy * .6;
      // Text types itself, lamps blink, signals cross the network, data sorts itself.
      float run = pow(fract(d.x * .16 - uTime * .45 + aPart.y * .3 + (net > .5 ? 0. : aPart.z * .29)), net > .5 ? 7. : 16.);
      g = c * run * (work > .5 || net > .5 ? .9 : 0.) + c * step(4.5, kind) * step(.5, fract(uTime * (.4 + aSeed.x * .9) + aSeed.y * 7.)) * .5 * (1. - step(.5, abs(aPart.y - 1.)));
      if (aPart.y > 2.5 && aPart.y < 3.5) p.y += work * sin(uTime * 1.6 + aPart.z * 1.9) * .1;
      // Everything steps back when one skill speaks.
      c *= 1. - uSkillLift * (1. - own) * .5;
      g = g * (1. - uSkillLift * (1. - own) * .8) + c * (own * .45 + busy * .4);
    } else if (f == 5) {
      vec3 n = normalize(p);
      float swell = .35 * sin(n.y * 5. + uStir * 1.1) * cos(n.x * 4. - uStir * .8);
      swell += uBusy * sin(n.z * 9. + uStir * 1.6) * .9;
      float ring = exp(-pow((acos(clamp(n.y, -1., 1.)) - uPulse * 3.6) * 2.6, 2.)) * step(uPulse, 1.);
      p += n * (swell * (.2 + uBusy * .12) + ring * .9);
      r = r * turnY(atan(n.x, n.z)) * turnX(-asin(n.y));
      // A volcano throws blocks up. They fall back to their place.
      vec3 vent = normalize(vec3(sin(uMoment.y * 40.), .35 + uMoment.y * .5, cos(uMoment.y * 40.)));
      float lava = smoothstep(.93, .99, dot(n, vent));
      float toss = max(0., sin(clamp(uMoment.x * 1.5 - aSeed.x * .5, 0., 1.) * 3.14159)) * lava;
      p += n * toss * (1.2 + aSeed.y * 2.6) + (aSeed.yzw - .5) * toss * 1.8;
      // The sea breathes. The land stays.
      if (kind < 1.5) p += n * sin(uTime * 1.6 + n.x * 9. + n.y * 7.) * .05;
      c = mix(c, paint(5, 5.), ring);
      // Network nodes on land, and a meridian that scans the planet. Both speed up while the chat waits.
      float node = step(2.5, kind) * step(.88, aSeed.y);
      float scan = pow(fract(atan(n.x, n.z) / 6.28318 - uStir * .09), 40.);
      c = mix(c, paint(5, 4.), min(1., toss * 2.));
      g = vec3(1., .3, .05) * toss + mix(DATA * scan * .8, vec3(1., .85, .3), node * (.4 + .6 * step(.4, fract(uStir * .5 + aSeed.w * 3.))));
      // A click makes a volcano: the ground shakes, a cone grows, lava runs down, bombs and smoke go up.
      float t = abs(uTapOn - 5.) < .5 ? uTap.z : 60.;
      if (t < 8.) {
        float R = length(d.xyz), H = R * .54;
        float a = acos(clamp(dot(n, uVent), -1., 1.));
        float up = smoothstep(.5, 1.9, t) * (1. - smoothstep(6.4, 7.8, t));
        vec3 e1 = normalize(cross(uVent, vec3(.31, .2, .93))), e2 = cross(uVent, e1);
        float cone = clamp(1. - a / .58, 0., 1.);
        float bowl = smoothstep(.13, .09, a);
        p += n * H * up * (cone * cone * .35 + cone * .65 - bowl * .22);
        p += (aSeed.yzw - .5) * .16 * smoothstep(0., .3, t) * (1. - smoothstep(1.4, 2.2, t));
        s *= 1. + step(.01, cone) * up * .55;
        c = mix(c, mix(vec3(.13, .05, .045), vec3(.3, .13, .09), aSeed.y), smoothstep(0., .2, cone) * up);
        // Streams from the crater to the sea.
        float side = atan(dot(n, e2), dot(n, e1));
        float stream = smoothstep(.35, .6, sin(side * 4. + sin(a * 9.) * .5)) * step(a, (t - 1.7) * .3) * step(a, .8);
        float lava = max(stream, bowl * step(1.5, t)) * up;
        c = mix(c, vec3(1., .16, .02), lava);
        g = mix(g, vec3(1., .1 + .34 * fract(a * 5. - t * .9), .02), lava);
        float on = smoothstep(1.5, 1.8, t) * (1. - smoothstep(5.8, 6.4, t)) * step(.86, aSeed.w);
        if (on > .5) {
          vec3 crater = uVent * (R + H * .75), aside = e1 * (aSeed.y - .5) + e2 * (aSeed.z - .5);
          if (aSeed.w > .92) {
            float go = fract(t * .6 + aSeed.x);
            p = crater + (uVent * 3.4 + aside * 3.4) * H * .8 * go - uVent * H * 2.9 * go * go;
            s *= 1.15 - go * .7;
            c = vec3(1., .25, .03); g = vec3(1., .5 - go * .35, .04);
          } else {
            float go = fract(t * .32 + aSeed.x);
            p = crater + uVent * H * 1.7 * go + aside * H * (.3 + go * 1.7);
            s *= (.9 + go * 2.4) * smoothstep(1., .75, go);
            c = mix(vec3(.12, .09, .1), vec3(.62, .55, .53), go); g = vec3(0.);
          }
        }
        s *= abs(on * 2. - 1.) * step(.86, aSeed.w) + step(aSeed.w, .86);
      }
    } else {
      p.z += sin(uTime * 1.1 + p.x * .7) * .22;
      p += (aSeed.xyz - .5) * burst * vec3(9., 7., 6.);
      r = r * turnX(uSwap * 6.28318) * turnY(burst * 3.);
      // The letters somersault one after the other.
      float turnNow = smoothstep(0., .4, uMoment.x * 1.6 - (uMoment.y > .5 ? p.x : -p.x) * .09 - .5);
      r = r * (uMoment.y > .25 && uMoment.y < .75 ? turnX(turnNow * 6.28318) : turnY(turnNow * 6.28318));
      p.y += sin(turnNow * 3.14159) * 1.1;
      g = DATA * pow(fract(p.x * .07 - p.y * .03 - uTime * .22), 22.) * .9;
    }
    if (f != 5) p = facing * p;
    else p = facing * turnY(uTime * .12) * p;
  }
  p += uCenters[f];
  // Small steps in brightness keep the blocks apart. The photo stays clean.
  if (f != 1) c *= .86 + aSeed.z * .28;
  feel(f, p, r, s, c, g);
}

/** Moves a block from one resting place to another. Each trip has its own path. */
void travel(float t, inout vec3 p, inout mat3 r, inout vec3 s, inout vec3 c, inout vec3 g, vec3 pb, mat3 rb, vec3 sb, vec3 cb, vec3 gb){
  // Each block leaves at its own moment, so the body pours instead of fading.
  t = smoothstep(aSeed.x * .45, .55 + aSeed.x * .45, t);
  float arc = sin(t * 3.14159);
  vec3 away = aSeed.yzw - .5;
  p = turnZ(arc * uFlight.x) * mix(p, pb, t);
  p += away * arc * vec3(5., 4., 5.) * uFlight.y + vec3(0., arc * uFlight.z, arc * 1.6);
  mat3 m = mat3(mix(r[0], rb[0], t), mix(r[1], rb[1], t), mix(r[2], rb[2], t));
  m[0] = normalize(m[0] + 1e-4); m[1] = normalize(m[1] - m[0] * dot(m[0], m[1])); m[2] = cross(m[0], m[1]);
  float spin = t * 6.28318;
  r = m * turnX(spin * sign(away.x)) * turnZ(spin * sign(away.y));
  s = mix(s, sb, t) * (1. - arc * .45);
  // In flight, some blocks turn into bits of light.
  g = mix(g, gb, t) + DATA * arc * step(.9, aSeed.y) * .8;
  c = mix(c, cb, t);
}

void placeBlock(){
  float at = clamp(uProgress, 0., 6.);
  int f = int(floor(at + 1e-4));
  float t = at - float(f);
  vec3 pb, sb, cb, gb; mat3 rb;
  shapeAt(f, gPlace, gTurn, gSize, vPaint, vGlow);
  if (t > .001) {
    shapeAt(f + 1, pb, rb, sb, cb, gb);
    travel(t, gPlace, gTurn, gSize, vPaint, vGlow, pb, rb, sb, cb, gb);
  }
  // A jump over many chapters goes straight to its goal.
  if (uLeap > 0.) {
    shapeAt(int(uGoal + .5), pb, rb, sb, cb, gb);
    travel(uLeap, gPlace, gTurn, gSize, vPaint, vGlow, pb, rb, sb, cb, gb);
  }
  vec3 away = aSeed.yzw - .5;

  if (uGold.z < 9.) {
    // A ring of gold runs out from the counter. Later each block gets its color back.
    float ring = uGold.z * 9. - distance(gPlace.xy, uGold.xy);
    float gold = smoothstep(0., 1.2, ring) * (1. - smoothstep(6.6, 7.6, uGold.z + aSeed.x));
    vPaint = mix(vPaint, vec3(1., .52, .04) * (.7 + aSeed.z * .5), gold * .94);
    vGlow = mix(vGlow, vec3(1., .72, .2) * pow(fract(gPlace.x * .09 + gPlace.y * .05 - uTime * .45), 12.), gold);
    gPlace.z += exp(-pow(ring - 1., 2.)) * 1.3;
  }

  // First paint: blocks fly in from depth.
  float enter = smoothstep(aSeed.w * .5, .5 + aSeed.w * .5, uIntro);
  gPlace = mix(gPlace + away * vec3(26., 18., 20.) + vec3(0., 0., 14.), gPlace, enter);
  gSize *= enter;
  gPlace.y += uWind * (aSeed.z - .35);

  vWorld = gPlace.xy;
}
`;

export const COLOR_PARS = /* glsl */ `
uniform vec2 uNight;
uniform vec3 uWave;
varying vec3 vPaint, vGlow;
varying vec2 vWorld;
`;

/** Night spreads from the pointer when the theme changes. */
export const COLOR_MAIN = /* glsl */ `
float reached = smoothstep(uWave.z, uWave.z - 5., distance(vWorld, uWave.xy));
float dark = mix(uNight.x, uNight.y, reached);
diffuseColor.rgb = mix(vPaint * mix(vec3(1.), vec3(.6, .68, .95), dark), vGlow, clamp(max(vGlow.g, vGlow.r), 0., 1.) * .85);
`;

/** Lamps and data shine by themselves, more at night. */
export const GLOW_MAIN = /* glsl */ `
totalEmissiveRadiance += vGlow * (.4 + dark * .8);
`;
