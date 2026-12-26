import { requestWithTimeout } from '@/lib/http-client'
import { createAtmosphere, type Sky } from '@/features/explore/lib/atmosphere'
import { createCoins } from '@/features/explore/lib/coins'
import { createCrowd, type Me } from '@/features/explore/lib/crowd'
import { createDance, type DanceHud } from '@/features/explore/lib/dance'
import { GANGWAY, SIDE } from '@/features/explore/lib/dock'
import { createFlight } from '@/features/explore/lib/flight'
import { createInput } from '@/features/explore/lib/input'
import { createLife } from '@/features/explore/lib/life'
import type { MissionId } from '@/features/explore/lib/missions'
import { takePhoto } from '@/features/explore/lib/photo'
import { createPuffs } from '@/features/explore/lib/puffs'
import { createQuest, type QuestHud } from '@/features/explore/lib/quest'
import { createRace, type RaceHud } from '@/features/explore/lib/race'
import { createScene } from '@/features/explore/lib/scene'
import type { Game } from '@/features/explore/lib/scores'
import { createSound } from '@/features/explore/lib/sound'
import { createVehicle } from '@/features/explore/lib/vehicle'
import { createView } from '@/features/explore/lib/view'
import { createWalker } from '@/features/explore/lib/walker'
import {
  CELL,
  COLUMN,
  heightAt,
  PLACES,
  type PlaceId,
  type Point,
  readWorld,
  type Spot,
  type World,
} from '@/features/explore/lib/world'
import { hasWebGL2 } from '@/lib/three-lifecycle'
import type { Theme, ThemePreference } from '@/lib/theme'

const FILE = '/explore/world.bin'
/** Meters. A place counts as reached inside this circle. */
const REACH = 7
/** Meters to the boat or the car where the visitor can get in. */
const BOARD = 6.5
/** Seconds: the camera above the map before it falls to the pier, and each half of a quick trip. */
const [HELLO, FADE] = [0.25, 0.75]
/** Seconds from the boat to the land, and the height of its deck in meters. */
const [CROSS, DECK] = [0.9, 0.5]
/** The camera flies this long between both halves. */
const PASSAGE = 0.8
/** Meters between two sounds of a foot. */
const PACE = 2.4
const CUBES = ['#7ff6ff', '#ffffff', '#9db4ff']
const PARTY = ['#ffc21a', '#ff3f7f', '#7ff6ff', '#7a3ff2']

export type Action = 'boat' | 'car' | 'dock' | 'leave' | 'fire' | 'dance'
/** A place on the small map in percent. Outside, the arrow waits at the edge. */
const inMap = (part: number) => Math.min(1, Math.max(0, part)) * 100

/** What the page shows above the drawing. */
export type Hud = {
  action: Action | null
  ride: 'foot' | 'boat' | 'car' | 'air'
  /** False until the visitor does something. */ moved: boolean
  coins: number
  whole: number
  game: RaceHud | DanceHud | null
  quest: QuestHud | null
  done: MissionId[]
  /** Visitors on the map now, with this one. */ crowd: number
}
type Options = {
  canvas: HTMLCanvasElement
  /** One element for each place. The engine keeps it above its place. */
  labels: HTMLElement[]
  stick: HTMLElement
  /** The small map, and the arrow on it. */
  chart: HTMLCanvasElement
  arrow: HTMLElement
  /** The mark of a mission on the small map. */
  flag: HTMLElement
  still: boolean
  /** From 0 to 1. */
  onLoad: (part: number) => void
  /** Ends when the page has time for heavy work. */
  quiet: () => Promise<void>
  /** `chosen` is true when the visitor asked for this place, and false when he walks there. */
  onPlace: (place: PlaceId | null, chosen: boolean) => void
  onOverview: (on: boolean) => void
  onHud: (hud: Hud) => void
  onEnd: (game: Game, value: number) => void
  /** The end of a mission. */
  onDone: (id: MissionId) => void
  onSky: (sky: Sky) => void
  /** The visitor pressed the key for a photo. */
  onPhoto: () => void
}
export type Explorer = Awaited<ReturnType<typeof createExplorer>>

/** Loads the map and tells how much of it is here. */
async function loadWorld({ onLoad, quiet }: Pick<Options, 'onLoad' | 'quiet'>) {
  const answer = await requestWithTimeout({}, (signal) => fetch(FILE, { signal }))

  if (!answer.ok) {
    throw new Error(`The map did not load: ${answer.status}`)
  }

  const whole = Number(answer.headers.get('content-length'))
  let here = 0
  const counter = new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
    transform(piece, stream) {
      here += piece.length
      onLoad(whole ? Math.min(1, here / whole) : 0.5)
      stream.enqueue(piece)
    },
  })

  const file = await new Response(
    answer.body!.pipeThrough(counter).pipeThrough(new DecompressionStream('gzip'))
  ).arrayBuffer()

  await quiet()

  return readWorld(file)
}

/** Paints the small map. The sea stays open. */
function drawChart(canvas: HTMLCanvasElement, { chart: { wide, deep, colors: squares }, colors }: World) {
  const context = canvas.getContext('2d')!

  Object.assign(canvas, { width: wide, height: deep })
  const picture = context.createImageData(wide, deep)

  squares.forEach((paint, i) => {
    if (paint < colors.length / 3) {
      picture.data.set([...colors.subarray(paint * 3, paint * 3 + 3), 255], i * 4)
    }
  })
  context.putImageData(picture, 0, 0)
}

/** Loads the map, connects the parts of the game, and draws them in each frame. */
export async function createExplorer({
  canvas,
  labels,
  stick,
  chart,
  arrow,
  flag,
  still,
  onLoad,
  quiet,
  onPlace,
  onOverview,
  onHud,
  onEnd,
  onDone,
  onSky,
  onPhoto,
}: Options) {
  if (!hasWebGL2()) {
    throw new Error('This browser cannot draw in 3D')
  }

  const world = await loadWorld({ onLoad, quiet })
  const { plan } = world
  const track = { line: plan.track.line, start: plan.track.start }
  const scene = createScene(canvas, world)

  scene.resize()
  drawChart(chart, world)
  const life = createLife(world, scene, track)
  const puffs = createPuffs(scene, still)
  const sound = createSound()
  const walker = createWalker({ world, scene, puffs, still })
  const view = createView({ world, scene, labels, still, onOverview })
  const vehicle = createVehicle({ world, scene, puffs, track, others: life.fleet, still, onHit })
  const flight = createFlight({
    world,
    walker,
    puffs,
    still,
    onShot(force) {
      view.hit(force)
      sound.play(force > 2 ? 'boom' : 'hit', force > 2 ? 0.7 : 1)
    },
  })
  const race = createRace({
    world,
    track,
    scene,
    puffs,
    vehicle,
    onEnd(ms) {
      sound.play('win')
      onEnd('race', ms)
    },
  })
  const dance = createDance({
    world,
    scene,
    puffs,
    onEnd(rounds) {
      sound.play('lose')
      onEnd('dance', rounds)
    },
  })
  const coins = createCoins(world, scene, puffs)
  const quest = createQuest({
    world,
    scene,
    puffs,
    onStep: () => sound.play('coin'),
    onDone(id) {
      sound.play('win')
      onDone(id)
    },
  })
  const crowd = createCrowd(scene)
  const atmosphere = createAtmosphere({ world, scene, puffs, sound, still, onShake: view.hit, onSky })
  /** True while the visitor sits in the boat or in the car. */
  let rides = false
  /** The way between the boat and the land. */
  let crossing: { seconds: number; from: Spot; to: Spot; aboard: boolean } | null = null
  /** A quick trip: the blocks fly away here and come together there. */
  let trip: { to: PlaceId; seconds: number; left: boolean } | null = null
  /** The place that the visitor chose for a trip, until he is there. */
  let chosen: PlaceId | null = null
  /** Number of the place where the walker is, or -1. */
  let here = -1
  let last = performance.now()
  let frame = 0
  let greeting = still ? 0 : HELLO
  let told = ''
  let moved = false
  let gone = false
  /** True while the visitor makes a photo: he stands, and only the camera moves. */
  let photo = false
  /** Meters since the last sound of a foot, and what the last sign was for. */
  let walked = 0
  let heard = ''
  /** The whole map in meters. */
  const [width, depth] = [world.wide * COLUMN, world.deep * COLUMN]

  vehicle.park('boat')

  if (coins.found === coins.whole) {
    walker.look.uGold.value = 1
  }

  const input = createInput({
    canvas,
    stick,
    onTap(left, top) {
      const to = free() && !rides ? view.pick(left, top) : null

      if (to) {
        moved = true
        walker.walkTo(to)
        view.setOverview(false)
      }
    },
    onTurn: view.turnBy,
    onZoom: view.zoom,
    onKey(code) {
      if (code === 'KeyM') {
        view.setOverview(!view.overview)
      } else if (code === 'KeyP') {
        onPhoto()
      } else if (code === 'Space') {
        if (free() && !rides) {
          sound.play('jump')
          walker.jump()
        }
      } else if (code.startsWith('Digit')) {
        const place = PLACES[Number(code.slice(5)) - 1]

        if (place) {
          go(place)
        }
      } else {
        act()
      }
    },
  })

  /** The boat or the car hits something. The visitor feels it and hears it. */
  function onHit(force: number) {
    view.hit(force)

    if (vehicle.kind === 'car') {
      sound.play(vehicle.busy ? 'boom' : 'hit', vehicle.busy ? force / 3 : force)
    } else {
      sound.play('splash', 0.4 + force * 0.4)
      sound.play('hit', force * 0.5)
    }
  }

  /** True when the visitor can decide what comes next. */
  function free() {
    return !gone && !photo && !trip && !crossing && !flight.on && !vehicle.busy
  }

  /** What the key E does here. */
  function actionHere(): Action | null {
    const { x, z } = walker.at

    if (!free() || dance.on) {
      return null
    }

    if (rides) {
      if (vehicle.kind === 'boat') {
        return vehicle.canDock() ? 'dock' : null
      }

      return Math.abs(vehicle.speed) < 7 && !race.holds && vehicle.exit() ? 'leave' : null
    }

    if (flight.near(x, z)) {
      return 'fire'
    }

    if (dance.has(x, z)) {
      return 'dance'
    }

    return Math.hypot(vehicle.at.x - x, vehicle.at.z - z) < BOARD ? vehicle.kind : null
  }

  function act() {
    const action = actionHere()

    if (!action) {
      return
    }

    view.setOverview(false)

    if (action === 'fire') {
      flight.fire(flight.near(walker.at.x, walker.at.z)!)
    } else if (action === 'dance') {
      dance.start()
      view.aim(30, 0)
    } else if (action === 'dock') {
      vehicle.dock()
    } else if (action === 'boat') {
      const { x, y, z } = walker.at

      crossing = { seconds: 0, from: [x, y, z], to: [vehicle.at.x, DECK, vehicle.at.z], aboard: true }
    } else if (action === 'leave') {
      const [x, z] = vehicle.exit()!

      rides = false
      race.stop()
      walker.put(x, z, vehicle.angle)
      view.aim()
    } else {
      rides = true
      view.aim(19)
    }
  }

  /** From the boat to the land when it lies there. */
  function goAshore([x, z]: Point) {
    crossing = {
      seconds: 0,
      from: [vehicle.at.x, DECK, vehicle.at.z],
      to: [x, Math.max(0, heightAt(world, x, z)) * CELL, z],
      aboard: false,
    }
    rides = false
    view.aim()
  }

  function moveCrossing(seconds: number, time: number) {
    if (!crossing) {
      return
    }

    crossing.seconds += still ? CROSS : seconds
    const { from, to, aboard } = crossing
    const part = Math.min(1, crossing.seconds / CROSS)
    const [x, z] = [from[0] + (to[0] - from[0]) * part, from[2] + (to[2] - from[2]) * part]
    const [boat, shore] = aboard ? [to, from] : [from, to]
    // First he goes to the side of the boat, then he walks down the gangway.
    const far = Math.hypot(x - boat[0], z - boat[2])
    const way = Math.max(0, far - SIDE) / Math.max(0.1, Math.hypot(shore[0] - boat[0], shore[2] - boat[2]) - SIDE)

    walker.cross(seconds, time, [x, GANGWAY + (shore[1] - GANGWAY) * Math.min(1, way), z])

    if (part >= 1) {
      crossing = null

      if (aboard) {
        rides = true
        vehicle.cast()
        view.aim(26)
      } else {
        walker.put(to[0], to[2])
      }
    }
  }

  function arrive() {
    const next =
      rides || crossing || flight.on || trip
        ? -1
        : PLACES.findIndex(
            (id) => Math.hypot(plan.places[id].stand[0] - walker.at.x, plan.places[id].stand[1] - walker.at.z) < REACH
          )

    if (next !== here) {
      here = next
      onPlace(PLACES[next] ?? null, next >= 0 && PLACES[next] === chosen)
      chosen = next >= 0 ? null : chosen
    }
  }

  function go(to: PlaceId) {
    if (!free()) {
      return
    }

    moved = true
    greeting = 0
    dance.stop()
    race.stop()

    if (rides) {
      rides = false
      walker.carry(0, 0, vehicle.at.x, vehicle.at.y + 0.6, vehicle.at.z, vehicle.angle)
    }

    chosen = to
    trip = { to, seconds: still ? FADE : 0, left: false }
    sound.play('whoosh')
    puffs.burst({ ...walker.at, colors: CUBES, count: 26, speed: 3, up: 11, size: 0.22, seconds: 1.2 })
    view.setOverview(false)
  }

  /** The walker is gone in the middle of the trip, so nobody sees the jump. */
  function moveTrip(seconds: number, time: number) {
    if (!trip) {
      return
    }

    trip.seconds += seconds
    const { to, seconds: now } = trip
    const { uGone } = walker.look

    if (now >= FADE && !trip.left) {
      const { stand, far } = plan.places[to]

      trip.left = true
      walker.put(...stand, 0)
      vehicle.park(to === 'tesla' ? 'car' : 'boat')
      view.aim(far, 0)
    }

    const back = now - FADE - PASSAGE

    uGone.value = now < FADE ? now / FADE : Math.min(1, Math.max(0, 1 - back / FADE))

    if (trip.left) {
      walker.update(0, time, null, false, 0)
    }

    if (back >= FADE || (still && trip.left)) {
      uGone.value = 0
      trip = null
      puffs.burst({ ...walker.at, colors: CUBES, count: 18, speed: 5, up: 4, size: 0.2 })
    }
  }

  function moveVisitor(seconds: number, time: number) {
    const { move, runs } = input
    const wants = !gone && !photo && (move.x !== 0 || move.z !== 0)

    if (wants) {
      moved = true
      greeting = 0
      view.setOverview(false)
    }

    if (trip) {
      moveTrip(seconds, time)
    } else if (crossing) {
      moveCrossing(seconds, time)
    } else if (flight.on) {
      if (flight.update(seconds, time)) {
        view.aim()
      }
    } else if (rides) {
      const { x, y, z } = vehicle.at

      walker.carry(seconds, time, x, vehicle.kind === 'boat' ? y + 0.5 : y, z, vehicle.angle)
    } else {
      walked += walker.update(seconds, time, wants ? Math.atan2(move.x, move.z) + view.turn : null, runs, view.turn)

      if (walked > PACE) {
        walked = 0
        sound.play('step', walker.ride > 0.5 || walker.hops ? 0 : 1)
      }
    }

    if (rides && vehicle.berth) {
      goAshore(vehicle.berth.land)
    }

    // The car has a roof, so its driver is not in the drawing.
    walker.look.uGone.value = trip
      ? walker.look.uGone.value
      : rides && (vehicle.kind === 'car' || vehicle.changes)
        ? 1
        : 0
    scene.shade.visible = !rides && !trip && !crossing
    vehicle.update(
      seconds,
      time,
      rides && !photo && !race.holds ? { throttle: -move.z, steer: move.x, boost: runs } : null
    )
    race.update(seconds, rides && vehicle.kind === 'car')
    dance.update(seconds, time, walker.at.x, walker.at.z)

    if (coins.update(time, walker.at.x, walker.at.y, walker.at.z)) {
      sound.play('coin')

      if (coins.found === coins.whole) {
        walker.look.uGold.value = 1
        sound.play('win')
        puffs.burst({ ...walker.at, colors: PARTY, count: 160, speed: 14, up: 18, size: 0.45, seconds: 2.4 })
      }
    }

    quest.update(time, walker.at.x, walker.at.z, !trip && !flight.on)
    arrive()
  }

  /** A sign for each number before the start, and for each good round of the dance. */
  function sign() {
    const game = race.hud ?? dance.hud
    const now = game?.kind === 'race' ? `race ${game.count}` : game ? `dance ${game.round}` : ''

    if (now !== heard) {
      heard = now

      if (game?.kind === 'race') {
        sound.play(game.count ? 'beep' : 'go')
      } else if (game?.round) {
        sound.play('coin')
      }
    }
  }

  /** What the other visitors see. */
  function me(): Me {
    const { x, y, z } = walker.at
    const kind = gone || trip ? 'away' : flight.on ? 'air' : rides ? vehicle.kind : walker.ride > 0.5 ? 'board' : 'foot'

    return { x, y, z, turn: rides ? vehicle.angle : walker.facing, kind, waves: walker.waves }
  }

  /** Tells the page only what changed. A clock changes ten times in one second. */
  function tell() {
    const game = race.hud ?? dance.hud
    const hud: Hud = {
      action: actionHere(),
      ride: flight.on ? 'air' : rides ? vehicle.kind : 'foot',
      moved,
      coins: coins.found,
      whole: coins.whole,
      quest: quest.hud,
      done: quest.done,
      crowd: crowd.size,
      game:
        game?.kind === 'race'
          ? { ...game, ms: Math.floor(game.ms / 100) * 100 }
          : game && { ...game, left: Math.round(game.left * 20) / 20 },
    }
    const text = JSON.stringify(hud)

    if (text !== told) {
      told = text
      onHud(hud)
    }

    arrow.style.translate = `${inMap(walker.at.x / width)}cqw ${inMap(walker.at.z / depth)}cqh`
    const { goal } = quest

    flag.hidden = !goal

    if (goal) {
      flag.style.translate = `${inMap(goal.x / width)}cqw ${inMap(goal.z / depth)}cqh`
    }

    arrow.style.rotate = `${-(rides ? vehicle.angle : view.turn + Math.PI)}rad`
  }

  function draw(now: number) {
    frame = requestAnimationFrame(draw)
    const elapsed = now - last
    const seconds = Math.min(elapsed / 1000, 0.05)
    const time = still ? 20 : now / 1000

    last = now
    scene.uniforms.uTime.value = time

    if (greeting > 0 && (greeting -= seconds) <= 0) {
      view.setOverview(false)
    }

    life.update(time, !(rides && vehicle.kind === 'car'))
    moveVisitor(seconds, time)
    atmosphere.update(seconds, time, {
      x: walker.at.x,
      z: walker.at.z,
      far: view.far,
      motor: rides ? { kind: vehicle.kind, speed: Math.abs(vehicle.speed) } : null,
    })
    crowd.update(seconds, time, me())
    puffs.update(seconds)
    view.update(
      seconds,
      {
        ...walker.at,
        chase: rides ? vehicle.angle : null,
        place: photo || walker.onWay || input.move.x || input.move.z || dance.on ? -1 : here,
        stretch: rides ? Math.abs(vehicle.speed) / 70 : flight.on ? 0.7 : walker.ride * 0.45,
      },
      input.spin
    )
    sign()
    tell()
    scene.draw(elapsed)
  }

  const sizes = new ResizeObserver(scene.resize)

  life.update(0, true)
  await scene.warm()
  sizes.observe(canvas)

  return {
    /** Starts to draw. The camera falls from the clouds to the visitor at the pier. */
    start() {
      view.rise(true)
      last = performance.now()
      frame = requestAnimationFrame(draw)
      view.aim(plan.places.welcome.far, 0)

      if (still) {
        view.setOverview(false)
      }
    },
    go,
    act,
    /** The camera goes up to the clouds, and nobody can play any more. */
    leave() {
      gone = true
      view.setOverview(true)
      view.rise(false)
    },
    setOverview: view.setOverview,
    setLight: (preference: ThemePreference, theme: Theme) => atmosphere.setLight(preference, theme),
    /** Starts a mission, or stops the one that runs. */
    setMission(id: MissionId | null) {
      moved = true
      greeting = 0
      view.setOverview(false)

      if (id) {
        quest.start(id)
      } else {
        quest.stop()
      }
    },
    get sounds() {
      return sound.on
    },
    toggleSound: sound.toggle,
    /** For a photo the walker stands and waves, and the camera is free. */
    setPhoto(on: boolean) {
      photo = on
      greeting = 0
      walker.waves = on
      view.setOverview(false)
      view.setPhoto(on)
    },
    /** A picture of this moment. */
    photograph() {
      sound.play('shutter')

      return takePhoto(scene, canvas)
    },
    /** Moves the middle of the drawing out of the way of the text. */
    setShift: view.setShift,
    dispose() {
      cancelAnimationFrame(frame)
      sizes.disconnect()
      input.dispose()
      puffs.dispose()
      dance.dispose()
      quest.dispose()
      crowd.dispose()
      atmosphere.dispose()
      sound.dispose()
      life.dispose()
      scene.dispose()
    },
  }
}
