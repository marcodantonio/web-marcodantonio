import type { Point } from './world.ts'

/** One small mission for each project, in the order of the projects of the site. */
export const MISSIONS = ['agents', 'vision', 'network', 'taste', 'rooms'] as const
export type MissionId = (typeof MISSIONS)[number]

/** Where the light of each step stands. The texts are in the dictionary, one for each step. */
export const STEPS: Record<MissionId, Point[]> = {
  agents: [
    [142, 302],
    [305, 387],
    [235, 306],
  ],
  vision: [
    [208, 329],
    [131, 373],
    [198, 206],
  ],
  network: [
    [106, 194],
    [264, 227],
    [391, 143],
  ],
  // The first one is on the sea.
  taste: [
    [268, 398],
    [130, 409],
    [213, 227],
  ],
  rooms: [
    [340, 87],
    [371, 193],
    [262, 337],
  ],
}
