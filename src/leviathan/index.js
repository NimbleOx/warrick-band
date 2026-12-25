import * as THREE from "three";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { createGiant } from "./giant.js";
import { createCraft } from "./craft.js";
import { createGarden } from "./garden.js";
import "./garden.css";
import { createSchools } from "./schools.js";
import { createSea } from "./sea.js";
import { createScore } from "./score.js";
import { direct, pose } from "./dive.js";
import { clamp, noiseTexture } from "./geometry.js";

function soundLevel({ spectrum, hzPerBin }, lo, hi) {
  if (!spectrum) return 0;
  let db = -Infinity;
  for (let i = Math.floor(lo / hzPerBin); i <= hi / hzPerBin && i < spectrum.length; i++) db = Math.max(db, spectrum[i]);
  return clamp((db + 78) / 65, 0, 1);
}

function lens(renderer) {
  const hdr = renderer.extensions.has("EXT_color_buffer_float");
  const target = new THREE.WebGLRenderTarget(4, 4, {
    type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType,
    samples: 2,
  });
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.4, 0.53, 0.72);
  const finish = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { picture: { value: target.texture } },
    vertexShader: /* glsl */`
      varying vec2 st;
      void main() {
        st = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D picture;
      varying vec2 st;
      void main() {
        vec3 c = texture2D(picture, st).rgb;
        c *= 1. - .51 * smoothstep(.19, .73, length(st - .5));
        gl_FragColor = vec4(c + vec3(.001, .0015, .003), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        float dither = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .005837))));
        gl_FragColor.rgb += (dither - .5) * .018;
      }`,
  }));
  return {
    render(scene, camera, width, height) {
      if (target.width !== width || target.height !== height) {
        renderer.setSize(width, height, false);
        target.setSize(width, height);
        bloom.setSize(width, height);
      }
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      if (hdr) bloom.render(renderer, null, target);
      renderer.setRenderTarget(null);
      finish.render(renderer);
    },
    dispose() {
      bloom.dispose();
      target.dispose();
      finish.material.dispose();
      finish.dispose();
    },
  };
}

export function createScene(canvas, feeds) {
  canvas.classList.add("leviathan");
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const camera = new THREE.PerspectiveCamera(46, 4 / 3, 0.5, 110);
  const scene = new THREE.Scene();
  const film = lens(renderer);
  const sun = new THREE.DirectionalLight(0xbfffff, 3);
  sun.position.set(-4, 10, 2);
  const rim = new THREE.DirectionalLight(0x87dcff, 3);
  rim.position.set(1, 4, -5);
  scene.add(new THREE.HemisphereLight(0xabeaff, 0x253b66, 1.5), sun, rim);

  const sea = createSea(scene);
  const schools = createSchools(scene);
  const grain = noiseTexture();
  const giant = createGiant(scene, grain);
  const craft = createCraft();
  scene.add(craft.root);
  const garden = createGarden(scene, canvas, grain);

  let song, score, dive;
  let time = 0, bass = 0, energy = 0, beat = 0;
  let disposed = false;
  const view = new THREE.Vector2();
  let start;
  canvas.addEventListener("pointerdown", (e) => {
    start = { x: e.clientX, y: e.clientY, offset: view.clone() };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!start) return;
    view.x = clamp(start.offset.x - (e.clientX - start.x) / canvas.clientWidth, -1, 1);
    view.y = clamp(start.offset.y + (e.clientY - start.y) / canvas.clientHeight, -1, 1);
  });
  const release = () => { start = null; };
  canvas.addEventListener("lostpointercapture", release);
  canvas.addEventListener("dblclick", (e) => {
    // Two quick taps on adjacent instruments can also fire a double-click.
    if (!garden.locate(e)) view.set(0, 0);
  });

  async function setSong(next) {
    if (song === next) return;
    song = next;
    const bars = next.info.length ?? 64;
    dive = direct(next.info, bars);
    score = createScore(next, [], bars);
    garden.cast([]);
    const current = () => !disposed && song === next;
    try {
      const tracks = await feeds.tracks(next, bars, current);
      if (current() && tracks) {
        score = createScore(next, tracks, bars);
        garden.cast(tracks);
      }
    } catch (error) {
      console.warn("Leviathan couldn't read the tracks:", error);
    }
  }

  function frame(f) {
    if (!f.w || !f.h || !score) return;
    const at = (import.meta.env.DEV && window.__where) || feeds.where();
    const { calm, dt } = f;
    const notes = score(at.step, at.sps);
    if (!calm) time += dt * (at.playing ? 1 : 0.42);
    const low = Math.max(notes.bass, soundLevel(f, 24, 145));
    const all = Math.max(notes.energy, soundLevel(f, 145, 8000));
    bass = THREE.MathUtils.damp(bass, at.playing ? low : 0, calm ? 2 : low > bass ? 13 : 4, dt);
    energy = THREE.MathUtils.damp(energy, at.playing ? all : 0, calm ? 2 : 7, dt);
    beat = THREE.MathUtils.damp(beat, at.playing ? notes.beat : 0, calm ? 2 : 9, dt);

    const dpr = Math.min(f.dpr, 2, Math.sqrt(1850000 / (f.w * f.h)));
    const w = Math.round(f.w * dpr), h = Math.round(f.h * dpr);
    camera.aspect = w / h;
    const state = { ...dive(at.step, calm), time, beat, dt, calm, playing: at.playing, bass, energy,
      camera, resolution: h, craft: craft.root.position };
    pose(giant.root, craft.root, camera, view, state);
    giant.update(state);
    craft.update(state);
    sea(state);
    garden.update(state, notes.parts);
    schools(state, notes.voices);
    film.render(scene, camera, w, h);
  }

  function dispose() {
    disposed = true;
    garden.dispose();
    const resources = new Set();
    scene.traverse((node) => {
      if (node.isInstancedMesh) resources.add(node);
      if (node.geometry) resources.add(node.geometry);
      if (!node.material) return;
      resources.add(node.material);
      for (const { value } of Object.values(node.material.uniforms ?? {})) {
        if (value?.isTexture) resources.add(value);
      }
    });
    for (const resource of resources) resource.dispose();
    film.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  return { setSong, frame, dispose };
}
