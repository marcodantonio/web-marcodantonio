import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { createBody } from "@/lib/stage/body";
import type { Space } from "@/lib/stage/space";

/** More pixels cost a lot and the eye does not see them. */
const SHARP = 2;
/** Milliseconds of a frame on a device that is too slow. */
const SLOW = 26;

/** False when the browser cannot draw in 3D. Three.js would write errors to the console. */
export function has3d() {
  const context = document.createElement("canvas").getContext("webgl2");

  context?.getExtension("WEBGL_lose_context")?.loseContext();

  return Boolean(context);
}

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
  let ratio = Math.min(window.devicePixelRatio, SHARP);
  let sampled = 0;
  let slow = 0;

  /** Sets the size of the picture. Without a size it keeps the last one. */
  const resize = (width = window.innerWidth, height = canvas.clientHeight || window.innerHeight) => {
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);

    return { width, height };
  };

  /** Protects slow devices: fewer pixels first, then no shadows. */
  function protect(elapsed: number) {
    if (elapsed >= 200 || ++sampled <= 40) {
      return;
    }

    slow = slow * 0.96 + elapsed * 0.04;

    if (slow <= SLOW || sampled <= 130) {
      return;
    }

    sampled = slow = 0;

    if (ratio > 1) {
      ratio = Math.max(1, ratio - 0.35);
      resize(view.width, view.height);
    } else {
      sun.castShadow = false;
    }
  }

  return {
    scene, resize,
    /** Draws at every frame of the screen. */
    pause: 0,
    draw(elapsed: number) {
      renderer.render(scene, camera);
      protect(elapsed);
    },
    dispose() {
      body.dispose();
      room.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
