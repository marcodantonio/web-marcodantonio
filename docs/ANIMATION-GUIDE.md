# Animation Guide

The page has one main motion: a body of blocks that changes shape with the scroll. Everything else supports it. Do not add isolated effects.

## The stage

`src/features/stage/stage.ts` mounts one fixed canvas behind the page and links the scroll to it. It loads `engine.ts` and the font for the greeting in parallel. When `has3d()` in `device.ts` finds WebGL 2, the stage also loads `scenery.ts` and the Three.js WebGL renderer at the same time.

- 4,096 blocks with a mouse, 2,304 on touch. They are one instanced mesh.
- The style is a tropical island that runs on technology. Every shape mixes nature with light that stands for data.
- Text and body change side at each chapter and at each project. The timeline uses the full width. `TEXT_SIDE` in `palette.ts` sets the sides.
- Each chapter owns one shape. The shape assembles while the top of the chapter crosses the viewport (`src/features/stage/lib/progress.ts`).
- Any shape can change straight into any other shape. `route.ts` follows the scroll between neighbors. When the target is far, it makes one direct change (a leap), so the shapes between them never mix.

| Chapter    | Shape                 | Meaning                                                                                                                                                                                    |
| ---------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `home`     | Shore ribbon          | Sand, foam, lagoon and deep water. Data packets run along its rows.                                                                                                                        |
| `about`    | Portrait              | A bust with real depth: photo colors, shaded by the relief, in front of turning sun rays. A scan line reads it.                                                                            |
| `projects` | One world per project | Scenes include an assistant with robots and a product belt with a camera. The others show a home lab, a podium and university rooms.                                                       |
| `path`     | Timeline              | One floating track for each job or degree, as long as its real time. A gate of light follows the scroll or the pointer and builds the tracks. Tracks side by side happen at the same time. |
| `skills`   | Five machines         | Code on a screen, servers, a neural network, sorted data, locks. One line, unit, neuron, bar or lock for each skill.                                                                       |
| `ask`      | Planet                | Sea, beaches and jungle with network nodes. Pulses when a question or an answer arrives.                                                                                                   |
| `contact`  | Word                  | `stage.word` in the active language.                                                                                                                                                       |

### Reactions

| Action                                             | Effect                                                                                                                                     |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Pointer or click on a chapter                      | See "One answer for each chapter".                                                                                                         |
| Click a link to the next or previous chapter       | A slow glide of about three seconds.                                                                                                       |
| Click a link to a far chapter                      | The text fades, the page moves at once, and the body changes straight to its goal.                                                         |
| Change project                                     | The world comes apart and its blocks build the next one on the other side.                                                                 |
| Choose a taste                                     | The podium changes order.                                                                                                                  |
| Hover or tap a skill, in the list or on the canvas | Its part comes forward with its name. The rest goes dark and the list marks the same skill.                                                |
| Wait for a chat answer                             | The planet stirs until the answer arrives.                                                                                                 |
| Click the crate                                    | It breaks. A coin flies to the counter under the header, with fruit or parrots. Every fifth coin turns the scene to gold for some seconds. |
| Click a drone                                      | An arm with a rifle comes from below, aims and shoots. The drone explodes.                                                                 |
| Click a bird                                       | A hand with seeds comes from below. The birds land on it, eat, and fly out of the window. A bird alone gets two friends.                   |
| Send an email                                      | The blocks spell `stage.thanks`.                                                                                                           |
| Change language                                    | The text turns into code and settles in the new language. The blocks spell the new word.                                                   |

### One answer for each chapter

`feel()` and `shapeAt()` in `shader.ts` hold these effects. No two chapters share a kind of motion. A click during an effect waits for its end (`BUSY` in `config.ts`). The header, the footer and all controls never start one.

| Chapter    | Pointer                                          | Click                                                                                                                                                                                 |
| ---------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `home`     | A hollow with foam                               | The tiles turn over one after the other, from day colors to sunset. The next click brings the day back.                                                                               |
| `about`    | The head follows, and a lens lifts the blocks    | The head comes apart in slices. Each one turns around, and its neighbors turn the other way.                                                                                          |
| `projects` | Drag turns the world. It comes back to its front | The world jumps and turns once around.                                                                                                                                                |
| `path`     | The gate follows the pointer                     | The gate locks on a start, an end or a month. The tracks shake like strings. A second click frees it. Drag moves it. A clear scroll takes it back. On touch, each tap fixes it again. |
| `skills`   | The skill in focus comes forward                 | The skill turns around. Other blocks go down like keys.                                                                                                                               |
| `ask`      | A tide follows. Drag turns the planet            | The ground shakes and a volcano grows there, with lava, bombs and smoke. The planet turns to show it from the side.                                                                   |
| `contact`  | Letters stick to the pointer                     | The word blows up. The blocks fall, bounce and lie on the ground, above the footer, for some seconds. Then they climb back. The pointer digs in the pile.                             |

### Files

- `shapes.ts`: resting place, size and paint number of each block. No Three.js, so Node tests it.
- `shader.ts`: morph, wind, pointer push, pulse, data lights and the night wave. The lit material and the shadow material use the same code.
- `palette.ts`: page colors for each chapter and theme, six block paints for each chapter, and the text sides.
- `worlds.ts`: the five project worlds and the life in them. No Three.js, so Node tests it.
- `timeline.ts`: tracks, dates and the timeline shape. `stack.ts`: the five machines and the box of each skill.
- `route.ts`: the way from one shape to another.
- `crate.ts`: the crate, its parachute and its pieces. `ledges.ts`: free places on the text and controls of the page. On a phone, only the home page uses them: elsewhere the text sheet would cut the crate in half.
- `visitors.ts`: parrots, drones and paper planes.
- `arm.ts`: the arm of the visitor, which answers a click on a guest. While it is there, the arm and the guests pass in front of the text, on their own canvas (`stage-front`). `props.ts`: the rifle, the hand, the forearm and the seeds as cubes.
- `signal.ts`: the values that the page writes and the engine reads. Call `pulseStage()` to send a pulse and `spellWord()` to change the word.

### Add or change a shape

1. Write a function in `shapes.ts` that returns `x, y, z, size` and a paint number from 0 to 5 for each block.
2. Store it in `layout()` in `space.ts`, and set its center and turn.
3. Add the chapter to `CHAPTERS` and to both palettes, `PAINTS` and `TEXT_SIDE`.
4. Extend `tests/stage.test.ts`, then run `npm test`.

### Nothing repeats

- `moods.ts` starts a random event every few seconds. `uMoment` holds its progress and its seed. Each shape has its own event. These include a breaker, a breath of depth on the face, a shiver along a track, a jump, an eruption and somersaulting letters.
- `uMood` changes the ribbon slowly. `uFlight` gives each trip between two chapters its own path.
- The crate always comes under a parachute of blocks: a melon, a palm leaf, a toucan or a hibiscus. It chooses its time, support, size, sign and glide. After the landing the canopy comes apart into petals. The crate always stands on something: a letter, a button, or a high point of the body. It moves with its support and leaves when the support goes away.
- Guests cross at random and stay out of the text. Without a pointer, the portrait looks at them.
- The last word greets in other languages.
- Do not add fixed loops or fixed delays. Use a random range.

### Project worlds

A world has a ground and up to 15 agents. `worldShape()` places the blocks and gives each one a part number: 0 is the ground, the others belong to an agent. `createWorld()` moves the agents. To add a world, write its plan and its life in `worlds.ts`, extend `WORLDS`, and run `npm test`. The smallest body has 2,304 blocks, so keep 250 of them free for the base.

### Timeline

`TRACKS` in `timeline.ts` holds the dates. `open: true` means that the exact start is not known, so the track fades in. `to: null` means that it still goes on. The texts are in `t.path`. Tracks that overlap need different slots.

### Change the portrait

The stage reads `public/portrait-relief.png`, 256 by 128 pixels. The left half is the photo. The right half is its height map: black is background, white is the tip of the nose. A new photo needs a new height map. The eyes are drawn by hand, because the sun hides them in the photo. `public/portrait.jpg` appears when the stage cannot draw.

## Type in motion

- The name in the hero trades letter width: a wide letter makes its neighbors narrow. The pointer or an idle wave drives it.
- Transforms place the letters of the name, so their changing width does not shift the layout.
- `ElasticTitle` opens a chapter title letter by letter with a scrubbed ScrollTrigger. It first gives each word its final width, so the lines never change.
- `src/lib/decode.ts` runs the language change. `src/lib/scramble.ts` picks signs of about the same width, so the text does not move.
- Both change the `wdth` and `wght` axes of Anybody.

## Interface motion

- The header markers and recommendation rows use the Web Animations API through `src/lib/flip.ts`. They move from their last visible positions to the new layout.
- `src/styles/interface-motion.css` animates the SVG score bars, chat messages and waiting dots. The first render already shows the scores.
- Turning on reduced motion cancels these animations. `tests/e2e/motion.spec.ts` covers rapid changes and interrupted transitions.
- `Detector` draws a box around the hovered control, with its kind and size.
- `Tracker` keeps detection boxes on the face, the crate and the skill in focus. The box of a skill follows the part as the shader draws it: nearer, larger and turned. The engine reports their place in `stageSignal.seen`.
- Text arrives from its own side with a CSS scroll timeline. Browsers without it show the text at once.
- CSS transitions handle project changes and small states.
- `src/layouts/site.ts` checks the motion setting before loading `src/lib/scroll-engine.ts` on idle or after a short delay. With reduced motion it skips the download and keeps native scrolling. Turning reduced motion off starts Lenis on the GSAP ticker. Turning it back on stops Lenis and restores native scrolling.
- Import GSAP only from `@/lib/gsap`.
- Read the scroll through `src/lib/scroll-signal` or ScrollTrigger. Do not add scroll listeners.

## Limits

- **Reduced motion:** the stage shows each finished shape with no travel. Projects and the timeline become normal lists. The stage, titles and name respond to changes in the system setting while the page is open.
- **2D fallback:** without WebGL 2, the stage skips the renderer download and uses `sketch.ts` to draw on a 2D canvas. The same sketch runs if `scenery.ts` or the WebGL renderer module fails to load. It uses 2,304 blocks at 30 frames per second, with fewer effects and no shadows. `poses.ts` is the simple twin of the block shader. Change both when a shape moves in a new way. Clicks, crates and guests work as in 3D.
- **Static portrait:** both renderers need the shared `three-core` module. If it fails to load or the stage cannot start, `html[data-stage="off"]` shows the portrait photo. All content stays readable.
- **Slow device:** the engine lowers the pixel ratio first, then removes shadows.
- **Hidden tab:** drawing stops.
- **Low window (599px or less):** projects and the timeline are not pinned.

## Explore page

- The map is far below the site. At the end of the home page, more scrolling does not move the page: it pulls the lower edge up. A short pull goes back like a spring. A long pull tears the page, and the visitor falls through all chapters to the clouds. The link in the footer does the same, for the keyboard and for screen readers.
- The clouds are the preloader. The meters and the bar show the real download. Then the clouds open and the camera falls to the visitor at the pier.
- Every link from the map to the site plays the sequence in reverse. The camera rises past the clouds and chapters. The page closes over its torn edge.
- With reduced motion there is no pull and no fall: the links open the other page, with still clouds while the map loads.
- WASD walks or drives, Shift runs and the arrows turn the camera. Space jumps and E uses a nearby object. M opens the map and I opens the place card. Escape closes either. Keys 1 to 9 go to a place. After 1.4 seconds of running the hoverboard comes. It leans in turns, flips in a jump, steers around things, and stops before a wall.
- By touch: a stick for the thumb (its edge runs), drag to turn, two fingers to zoom, a tap to go to a point.
- A quick trip takes the walker apart block by block and builds him again at the other place.
- The boat waits at the pier. It can go 110 meters out of the map in each direction. On the beach of the race island it becomes a Tesla, and at the water the car becomes a boat again. Behind a vehicle the camera follows by itself. After three seconds without a way out, the car goes back to the track and the boat to the pier.
- A hard hit makes the car explode, and small hits add up until it does. Its blocks come together again on the track. Two boats push each other away.
- A slow boat with its bow at an island comes alongside, and a gangway opens. E does it too. The visitor walks ashore and can go aboard again. The gangway comes out of the boat piece by piece.
- Where it is too steep to stand, the walker slides down. Over an edge he falls faster and faster, and a hard landing makes dust.
- The flying island is a cone of rock. Under it there is no land: the open sea goes down in a funnel with a whirl in the middle. Streaks of wind come out of the throat, and loose rocks turn around the cone. The current pulls a boat that comes near. In the funnel the boat turns down to the middle, and the wind throws it back to calm water.
- The cannon shoots the walker to the flying island, and another one shoots him back.
- The checkered line starts the race: two laps of 716 meters with hills, blue arrows for speed, and the ghost of your best race. The dance floor starts with E: stand on the color before the time ends. Each round is shorter.
- With all 50 golden blocks the walker turns to gold.
- With reduced motion trips end at once, there is no smoke and no shake, and nothing moves by itself.
- The dark theme is the night: lamps, screens and the lighthouse turn on.
- With the automatic theme the time goes on during the game: 200 seconds of day, 36 of evening, 130 of night and 30 of dawn. The page takes the theme and the color of the sky. A visitor who picks a theme keeps that light.
- After 100 seconds it rains for 55 seconds, and again every 260 seconds. Every second rain is a storm with lightning. The sea gets white tops and the boats rock more.
- After 45 seconds the volcano throws fire and stones for 16 seconds, and again every 170 seconds. The sky turns red, and near the volcano the ground shakes. The stones fall only in the sea.
- Sounds start after the first touch or key. The button turns them off, and the browser remembers it.
- Five missions, one for each project. A column of light and the small map show the next point. At the end a card tells about the project.
- The camera button (or P) clears the page: drag, zoom and take a picture. The visitor can download it or share it.
- Other visitors on the map are small people in other colors. They walk, ride, sail and drive.
