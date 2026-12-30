import * as THREE from 'three'
import { AWAY, SUNSET, TILT } from '@/features/stage/lib/config'
import { CHAPTERS, PAINTS } from '@/features/stage/lib/palette'
import { stageSignal } from '@/features/stage/lib/signal'
import { AGENTS, TOYS } from '@/features/stage/lib/worlds'
import type { ExplicitTheme as Theme } from '@/lib/theme-preference'

type UniformOptions = {
  shapes: THREE.DataTexture
  kinds: THREE.DataTexture
  side: number
  theme: Theme
  still: boolean
}

/** Everything that the shader reads. */
export function createUniforms({ shapes, kinds, side, theme, still }: UniformOptions) {
  const night = Number(theme === 'dark')

  return {
    uShapes: { value: shapes },
    uKinds: { value: kinds },
    uSide: { value: side },
    uProgress: { value: stageSignal.progress },
    uTime: { value: 0 },
    uGoal: { value: 0 },
    uLeap: { value: 0 },
    uIntro: { value: still ? 1 : 0 },
    uPulse: { value: 2 },
    uGroup: { value: -1 },
    uWind: { value: 0 },
    uSkill: { value: -1 },
    uSkillLift: { value: 0 },
    uPivot: { value: new THREE.Vector3() },
    uSwap: { value: 0 },
    uStir: { value: 0 },
    uBusy: { value: 0 },
    uNow: { value: 0 },
    uUnit: { value: 1 },
    uHold: { value: 0 },
    uGold: { value: new THREE.Vector3(0, 0, 60) },
    uLive: { value: [0, 0, 0, 0, 0, 0, 0] },
    uTap: { value: new THREE.Vector3(0, 0, 60) },
    uTapOn: { value: -1 },
    uShore: { value: new THREE.Vector2() },
    uSunset: { value: SUNSET.map((hex) => new THREE.Color(hex)) },
    uVent: { value: new THREE.Vector3(0, 1, 0) },
    uFloor: { value: 0 },
    uView: { value: new THREE.Vector2(20, 12) },
    uPointer: { value: new THREE.Vector3(0, 0, 0) },
    uCenters: { value: Array.from({ length: 7 }, () => new THREE.Vector3()) },
    uTurns: { value: TILT.map(([x, y], i) => new THREE.Vector3(x, y * AWAY[i]!, 0)) },
    uPaints: { value: CHAPTERS.flatMap((name) => PAINTS[name].map((hex) => new THREE.Color(hex))) },
    uNight: { value: new THREE.Vector2(night, night) },
    uAgents: { value: Array.from({ length: AGENTS * 4 }, () => new THREE.Vector4()) },
    uToys: { value: TOYS.map((hex) => new THREE.Color(hex)) },
    uWorld: { value: new THREE.Vector2(stageSignal.project, stageSignal.project) },
    uFly: { value: 0 },
    uMoment: { value: new THREE.Vector2() },
    uMood: { value: new THREE.Vector3() },
    uFlight: { value: new THREE.Vector3(0, 1, 0) },
    uWave: { value: new THREE.Vector3(0, 0, 60) },
  }
}

export type Uniforms = ReturnType<typeof createUniforms>
