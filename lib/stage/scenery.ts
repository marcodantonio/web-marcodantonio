import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { createBody } from "@/lib/stage/body";
import { createSharpness } from "@/lib/stage/device";
import type { Space } from "@/lib/stage/space";

/** The renderer, the light, the room that the blocks reflect, and the body. */
export function createScenery(canvas: HTMLCanvasElement, space: Space) {
  const { touch, camera, view } = space;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = !touch;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = pmrem.fromScene(new RoomEnvironment(), 0.04);

  scene.environment = room.texture;
  scene.environmentIntensity = 0.55;
  const sun = new THREE.DirectionalLight(0xfff3dc, 2.6);

  sun.position.set(-7, 10, 13);
  sun.castShadow = !touch;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 9, bottom: -9, near: 1, far: 45 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  const body = createBody(scene, space);
  // Slow devices get fewer pixels first, then no shadows.
  const sharpness = createSharpness(() => resize(view.width, view.height), () => {
    sun.castShadow = false;
  });

  /** Sets the size of the picture. Without a size it keeps the last one. */
  const resize = (width = window.innerWidth, height = canvas.clientHeight || window.innerHeight) => {
    renderer.setPixelRatio(sharpness.ratio);
    renderer.setSize(width, height, false);

    return { width, height };
  };

  return {
    scene, resize,
    /** Draws at every frame of the screen. */
    pause: 0,
    draw(elapsed: number) {
      renderer.render(scene, camera);
      sharpness.watch(elapsed);
    },
    dispose() {
      body.dispose();
      room.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
