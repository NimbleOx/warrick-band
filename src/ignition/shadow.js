import * as THREE from "three";
import { v3 } from "./build.js";

// One shadow map for whichever light is the key: the brightest floodlight on
// the pad, the moon on the climb, the sun once it is up. The hull and the
// apron both read it.
const SIZE = 2048;

export function createShadow(renderer, lights) {
  const depthTexture = new THREE.DepthTexture(SIZE, SIZE, THREE.UnsignedIntType);
  const target = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthTexture, colorSpace: THREE.NoColorSpace });
  depthTexture.minFilter = depthTexture.magFilter = THREE.NearestFilter;
  const plain = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const spot = new THREE.PerspectiveCamera(70, 1, 20, 420);
  const beam = new THREE.OrthographicCamera(-60, 60, 60, -60, 1, 400);
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const { shadowMap, shadowMatrix, shadowKey } = lights.uniforms;
  shadowMap.value = depthTexture;
  const at = v3();

  /** key: 0 the first floodlight, 1 the moon, 2 the sun. `focus` and `reach` bound what casts. */
  function render(scene, key, focus, reach) {
    let view = beam;
    if (key === 0) {
      view = spot;
      const lamp = lights.uniforms.lamps.value[0];
      spot.position.set(lamp.x, lamp.y, lamp.z);
      spot.lookAt(focus);
    } else {
      const from = key === 1 ? lights.uniforms.moon.value : lights.uniforms.sun.value;
      beam.left = beam.bottom = -reach;
      beam.right = beam.top = reach;
      beam.far = reach * 4;
      beam.updateProjectionMatrix();
      beam.position.copy(focus).addScaledVector(from, reach * 2);
      beam.up.copy(Math.abs(from.y) > 0.9 ? at.set(1, 0, 0) : at.set(0, 1, 0));
      beam.lookAt(focus);
    }
    view.updateMatrixWorld(true);
    shadowMatrix.value.copy(bias).multiply(view.projectionMatrix).multiply(view.matrixWorldInverse);
    shadowKey.value = -1; // never read the map while it is being drawn
    scene.overrideMaterial = plain;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, view);
    scene.overrideMaterial = null;
    shadowKey.value = key;
  }
  return {
    render,
    dispose() {
      target.dispose();
      depthTexture.dispose();
      plain.dispose();
    },
  };
}
