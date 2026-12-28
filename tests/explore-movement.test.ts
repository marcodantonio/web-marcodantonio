import * as THREE from 'three'
import { describe, expect, test, vi } from 'vitest'
import type { Scene } from '../src/features/explore/lib/scene.ts'
import { createVehicle, type Other } from '../src/features/explore/lib/vehicle.ts'
import { createWalker } from '../src/features/explore/lib/walker.ts'
import { COLUMN, type Plan, type World } from '../src/features/explore/lib/world.ts'

const ignore = () => undefined

/** Keep the real movement and collision code, without a canvas or a WebGL renderer. */
function sceneWithoutDrawing(): Scene {
  return {
    camera: new THREE.PerspectiveCamera(),
    size: { width: 1, height: 1 },
    uniforms: {
      uTime: { value: 0 },
      uWhirl: { value: new THREE.Vector4() },
      uNight: { value: 0 },
      uDusk: { value: 0 },
      uRain: { value: 0 },
      uFlash: { value: 0 },
      uEmber: { value: 0 },
      uMist: { value: new THREE.Vector2() },
      uPaints: { value: [] },
    },
    shade: new THREE.Mesh(new THREE.CircleGeometry(), new THREE.MeshBasicMaterial()),
    flock: () => ignore,
    add: () => new THREE.Scene(),
    warm: () => Promise.resolve(),
    resize: ignore,
    draw: ignore,
    copyTo: ignore,
    dispose: ignore,
  }
}

/** A straight beach at z = 40 separates open water from a flat race island one meter above sea level. */
function beach(still = false) {
  const wide = 200
  const cells = wide * wide
  const shore = (40 / COLUMN) * wide
  const place: Plan['places']['welcome'] = { stand: [40.2, 46.2], look: [40, 1, 45], far: 10 }
  const world: World = {
    wide,
    deep: wide,
    walk: new Uint8Array(cells).fill(6, shore),
    sail: new Uint8Array(cells).fill(1, 0, shore),
    steep: new Uint8Array(cells),
    tops: new Uint8Array(cells / 4),
    colors: new Uint8Array(),
    chunks: [],
    sea: { wide: 0, deep: 0, tiles: new Uint8Array() },
    chart: { wide: 0, deep: 0, colors: new Uint8Array() },
    plan: {
      places: {
        welcome: place,
        about: place,
        projects: place,
        path: place,
        education: place,
        skills: place,
        tesla: place,
        dance: place,
        contact: place,
      },
      track: {
        line: [
          [40, 44],
          [40, 64],
          [20, 64],
          [20, 44],
        ],
        start: 0,
        lane: 12,
        pads: [],
      },
      race: [40, 60, 30, 30],
      mooring: [40, 35.9, 0],
      parking: [40, 42.6, Math.PI],
      whirl: [12, 14, 5, 4],
      floor: { x: 0, z: 0, y: 0, tile: 1, wide: 1, deep: 1 },
      cannons: [],
      crater: [0, 0],
      sky: [0, 0, 0, 0, 0],
      lantern: [0, 0, 0],
      life: { boats: [], drones: [], clouds: [], balloons: [], gulls: [], whales: [] },
      coins: [],
    },
  }

  return { world, scene: sceneWithoutDrawing(), puffs: { burst: vi.fn(), update: ignore, dispose: ignore }, still }
}

describe('Explore on foot', () => {
  test('manual steering cancels a planned route, while reduced motion reaches the destination immediately', () => {
    const walker = createWalker(beach())
    walker.walkTo([40.2, 54.2])
    expect(walker.onWay).toBe(true)
    const moved = walker.update(0.1, 0.1, Math.PI / 2, false, 0)
    expect(walker.onWay).toBe(false)
    expect(walker.at.x).toBeCloseTo(40.2 + moved)
    expect(walker.at.z).toBeCloseTo(46.2)
    expect(moved).toBeGreaterThan(0)

    const still = createWalker(beach(true))
    still.walkTo([40.2, 54.2])
    expect(still.onWay).toBe(false)
    expect(still.at.z).toBeCloseTo(54.2)
    expect(still.at.y).toBeCloseTo(1)
  })

  test('the board needs a sustained run and space ahead, and retracts when the runner stops', () => {
    const clear = createWalker(beach())
    const blocked = createWalker(beach())
    blocked.put(54.2, 46.2)

    for (let frame = 1; frame <= 11; frame++) {
      clear.update(0.125, frame / 8, Math.PI / 2, true, 0)
      blocked.update(0.125, frame / 8, Math.PI / 2, true, 0)
    }

    expect(clear.ride).toBe(0)
    clear.update(0.125, 1.5, Math.PI / 2, true, 0)
    blocked.update(0.125, 1.5, Math.PI / 2, true, 0)
    expect(clear.ride).toBeGreaterThan(0.5)
    expect(blocked.ride).toBe(0)
    clear.update(0.2, 1.7, null, false, 0)
    expect(clear.ride).toBe(0)
  })

  test('a second jump in midair cannot delay landing and boarding cancels the jump and route', () => {
    const walker = createWalker(beach())
    walker.jump()

    for (let frame = 1; frame <= 14; frame++) {
      walker.update(0.05, frame / 20, null, false, 0)

      if (frame === 7) {
        expect(walker.hops).toBe(true)
        walker.jump()
      }
    }

    expect(walker.hops).toBe(false)

    walker.walkTo([40.2, 54.2])
    walker.jump()
    expect(walker.onWay).toBe(true)
    expect(walker.hops).toBe(true)
    walker.carry(0.1, 0.8, 37, 2, 30, Math.PI)
    expect(walker.at).toEqual({ x: 37, y: 2, z: 30 })
    expect(walker.facing).toBe(Math.PI)
    expect(walker.hops).toBe(false)
    expect(walker.onWay).toBe(false)
  })

  test('a fall commits to its landing despite reverse input and produces dust only once', () => {
    const options = beach()
    options.world.walk.fill(16, (40 / COLUMN) * options.world.wide, (48 / COLUMN) * options.world.wide)
    const walker = createWalker(options)
    walker.put(40.2, 47.8)
    expect(walker.at.y).toBeCloseTo(3)
    walker.update(0.04, 0.04, 0, false, 0)
    const edge = walker.at.z
    walker.update(0.02, 0.06, Math.PI, false, 0)
    expect(walker.at.z).toBeGreaterThan(edge)
    expect(walker.at.y).toBeLessThan(3)
    expect(options.puffs.burst).not.toHaveBeenCalled()

    for (let frame = 1; frame <= 10; frame++) {
      walker.update(0.05, 0.06 + frame / 20, null, false, 0)
    }

    expect(walker.at.z).toBeGreaterThan(48)
    expect(walker.at.y).toBeCloseTo(1)
    expect(options.puffs.burst).toHaveBeenCalledTimes(1)
  })
})

const forward = { throttle: 1, steer: 0, boost: false }

/** Each vehicle owns a separate map and fleet so collision impulses cannot leak across cases. */
function parked(kind: 'boat' | 'car', options = beach()) {
  const { world } = options
  const others: Other[] = []
  const onHit = vi.fn()
  const vehicle = createVehicle({ ...options, track: world.plan.track, others, onHit })
  vehicle.park(kind)

  return { vehicle, others, onHit }
}

describe('Explore by boat and car', () => {
  test('the beach crossing takes control in both directions and keeps the heading', () => {
    for (const kind of ['boat', 'car'] as const) {
      const { vehicle } = parked(kind)
      const heading = vehicle.angle
      vehicle.update(0.25, 0.25, forward)
      expect(vehicle.changes).toBe(true)
      expect(vehicle.busy).toBe(true)
      vehicle.update(0.45, 0.7, { throttle: -1, steer: 1, boost: true })
      expect(vehicle.kind).toBe(kind)
      vehicle.update(0.45, 1.15, null)
      expect(vehicle.kind).toBe(kind === 'boat' ? 'car' : 'boat')
      expect(vehicle.busy).toBe(false)
      expect(vehicle.angle).toBeCloseTo(heading)
      expect(vehicle.speed).toBeGreaterThan(0)
      expect(vehicle.exit() !== null).toBe(kind === 'boat')
    }
  })

  test('docking cannot restart in progress and the moored boat stays still until cast off', () => {
    const { vehicle } = parked('boat')
    expect(vehicle.canDock()).toBe(true)
    expect(vehicle.dock()).toBe(true)
    expect(vehicle.dock()).toBe(false)
    vehicle.update(0.8, 0.8, forward)
    expect(vehicle.busy).toBe(true)
    expect(vehicle.berth).toBeNull()
    vehicle.update(0.8, 1.6, forward)
    expect(vehicle.busy).toBe(false)
    expect(vehicle.berth).not.toBeNull()
    const position = { ...vehicle.at }
    vehicle.update(0.1, 1.7, forward)
    expect(vehicle.at).toEqual(position)
    expect(vehicle.speed).toBe(0)
    vehicle.cast()
    expect(vehicle.berth).toBeNull()
    vehicle.update(0.1, 1.8, forward)
    expect(vehicle.speed).toBeGreaterThan(0)
  })

  test('only an approaching boat transfers momentum to its neighbor', () => {
    const options = beach()
    options.world.plan.mooring = [40, 18, 0]
    const { vehicle, others } = parked('boat', options)
    const behind = { x: 40, z: 13, push: { x: 0, z: 0 } }
    const ahead = { x: 40, z: 24, push: { x: 0, z: 0 } }
    others.push(behind, ahead)
    vehicle.update(0.1, 0.1, forward)
    expect(behind.push).toEqual({ x: 0, z: 0 })
    expect(ahead.push.z).toBeGreaterThan(0)
    expect(ahead.push.x).toBe(0)
    expect(vehicle.at.z).toBe(18)
  })

  test('a hard impact stops the car until it is rebuilt behind the start gate', () => {
    const options = beach()
    options.world.plan.parking = [40, 44, 0]
    options.world.walk.fill(22, (60 / COLUMN) * options.world.wide)
    const { vehicle, onHit } = parked('car', options)

    for (let frame = 1; frame <= 50 && !vehicle.busy; frame++) {
      vehicle.update(0.05, frame / 20, forward)
    }

    expect(vehicle.busy).toBe(true)
    expect(vehicle.changes).toBe(false)
    expect(vehicle.speed).toBe(0)
    vehicle.update(1.6, 4.1, forward)
    expect(onHit).toHaveBeenCalled()
    vehicle.update(0.2, 4.3, forward)
    expect(vehicle.busy).toBe(true)
    expect(vehicle.at).toEqual({ x: 20, y: 1, z: 44 })
    vehicle.update(0.9, 5.2, forward)
    expect(vehicle.busy).toBe(false)
    expect(vehicle.speed).toBe(0)
  })

  test('reduced motion returns a trapped boat to calm water on the next update', () => {
    const options = beach(true)
    const [x, z, radius] = options.world.plan.whirl
    options.world.plan.mooring = [x, z, 0]
    const { vehicle } = parked('boat', options)
    vehicle.update(0.05, 0.05, forward)
    expect(vehicle.busy).toBe(true)
    expect(vehicle.speed).toBe(0)
    expect(vehicle.at.y).toBeLessThan(0)
    vehicle.update(0.05, 0.1, null)
    expect(vehicle.busy).toBe(false)
    expect(vehicle.at.y).toBe(0)
    expect(Math.hypot(vehicle.at.x - x, vehicle.at.z - z)).toBeGreaterThan(radius)
    expect(vehicle.speed).toBeGreaterThan(0)
  })
})
