import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { BLOCK_VERTEX, COLOR_MAIN, COLOR_PARS, GLOW_MAIN } from "@/lib/stage/shader";
import { noise, portraitShape } from "@/lib/stage/shapes";
import type { Space } from "@/lib/stage/space";
import { stackShape } from "@/lib/stage/stack";

/** What never changes in a block: four random numbers, its owners in three shapes, and its color in the photo. */
export function blockTraits({ count, face, skills, tracks }: Space) {
  const seeds = Float32Array.from({ length: count * 4 }, (_, i) => noise(i + 1));
  const owners = new Float32Array(count * 3);
  const { groups, parts } = stackShape(count, skills, 1);
  const source = portraitShape(count, 1, face).source;
  const photo = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    owners.set([tracks[i], groups[i], parts[i]], i * 3);
    photo.set(face.colors.subarray(source[i] * 3, source[i] * 3 + 3), i * 3);
  }

  return { seeds, owners, photo };
}

/** The one mesh of the site: thousands of blocks that the shader puts in place. */
export function createBody(scene: THREE.Scene, space: Space) {
  const { count, uniforms, touch } = space;
  const box = new RoundedBoxGeometry(1, 1, 1, 1, 0.13);
  const geometry = new THREE.InstancedBufferGeometry();

  geometry.index = box.index;
  geometry.setAttribute("position", box.getAttribute("position"));
  geometry.setAttribute("normal", box.getAttribute("normal"));
  geometry.instanceCount = count;
  const { seeds, owners, photo } = blockTraits(space);

  geometry.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 4));
  geometry.setAttribute("aPart", new THREE.InstancedBufferAttribute(owners, 3));
  geometry.setAttribute("aPhoto", new THREE.InstancedBufferAttribute(photo, 3));

  const moveBlocks = (material: THREE.Material) => {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace("void main() {", `${BLOCK_VERTEX}\nvoid main() {\nplaceBlock();`)
        .replace("#include <beginnormal_vertex>", "vec3 objectNormal = gTurn * normal;")
        .replace("#include <begin_vertex>", "vec3 transformed = gPlace + gTurn * (position * gSize);");
      shader.fragmentShader = shader.fragmentShader
        .replace("void main() {", `${COLOR_PARS}\nvoid main() {`)
        .replace("#include <color_fragment>", COLOR_MAIN)
        .replace("#include <emissivemap_fragment>", GLOW_MAIN);
    };
  };

  const material = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.02 });
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });

  moveBlocks(material);
  moveBlocks(depth);
  const body = new THREE.Mesh(geometry, material);

  body.customDepthMaterial = depth;
  body.frustumCulled = false;
  body.castShadow = body.receiveShadow = !touch;
  scene.add(body);

  return {
    dispose() {
      for (const item of [box, geometry, material, depth]) {
        item.dispose();
      }
    },
  };
}
