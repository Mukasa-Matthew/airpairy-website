// Vanilla three.js port of the app's RouterScene — same GLB, same material
// upgrades, same scroll-driven explode. Loaded lazily so first paint never
// waits on WebGL.
import * as THREE from "three";
import { GLTFLoader } from "../vendor/loaders/GLTFLoader.js";
import { HDRLoader } from "../vendor/loaders/HDRLoader.js";

const MODEL_URL = "assets/models/airpairy-router.glb";
const HDR_URL = "assets/hdri/studio.hdr";

/** Fine plastic grain: a bump map, so highlights break up instead of looking like CG. */
function grainTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d");
  const image = context.createImageData(size, size);
  for (let i = 0; i < image.data.length; i += 4) {
    const v = 110 + Math.random() * 70;
    image.data[i] = image.data[i + 1] = image.data[i + 2] = v;
    image.data[i + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2.4, 2.4);
  return texture;
}

/** The printed board: copper traces under solder mask, vias, and white silkscreen. */
function boardTexture() {
  const width = 2048, height = 1344;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext("2d");
  c.fillStyle = "#0F2D5C";
  c.fillRect(0, 0, width, height);

  c.lineCap = "round";
  c.lineJoin = "round";
  for (let i = 0; i < 340; i++) {
    let x = Math.random() * width, y = Math.random() * height;
    c.strokeStyle = Math.random() > 0.25 ? "rgba(59,110,214,0.75)" : "rgba(214,170,84,0.35)";
    c.lineWidth = Math.random() > 0.8 ? 7 : 2.5;
    c.beginPath();
    c.moveTo(x, y);
    for (let s = 0; s < 3; s++) {
      const run = 50 + Math.random() * 280;
      const dir = Math.floor(Math.random() * 4);
      if (dir === 0) x += run; else if (dir === 1) x -= run; else if (dir === 2) { x += run * 0.7; y += run * 0.7; } else y += run;
      c.lineTo(x, y);
    }
    c.stroke();
  }
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * width, y = Math.random() * height;
    c.fillStyle = "#D6AA54";
    c.beginPath(); c.arc(x, y, 5.5, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#081A36";
    c.beginPath(); c.arc(x, y, 2.4, 0, Math.PI * 2); c.fill();
  }

  c.fillStyle = "rgba(236,244,240,0.92)";
  c.strokeStyle = "rgba(236,244,240,0.85)";
  c.lineWidth = 2.5;
  c.font = "600 34px Arial, sans-serif";
  c.fillText("AIRPAIRY AP-1  REV B", 1120, 1250);
  c.font = "500 19px Arial, sans-serif";
  [["U1", 690, 560], ["U2", 1120, 330], ["U3", 1120, 790], ["C14", 150, 300], ["C15", 150, 470], ["L2", 410, 150], ["L3", 540, 150], ["J1", 300, 90], ["RF1", 1500, 290], ["RF2", 1500, 770], ["ANT1", 1860, 90], ["ANT2", 110, 90]]
    .forEach(([text, x, y]) => c.fillText(String(text), x, y));
  c.strokeRect(420, 300, 560, 560);
  c.strokeRect(1400, 250, 460, 380);
  c.strokeRect(1400, 710, 460, 380);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function surfaceMaterials() {
  const grain = grainTexture();
  const board = boardTexture();
  const shell = (color, roughness) => new THREE.MeshPhysicalMaterial({ color, roughness, metalness: 0.15, clearcoat: 0.28, clearcoatRoughness: 0.42, bumpMap: grain, bumpScale: 0.35 });
  const materials = {
    "Lagoon Ink": shell("#122B49", 0.44),
    "Graphite": shell("#0E1726", 0.52),
    "Solder Mask": new THREE.MeshPhysicalMaterial({ map: board, roughness: 0.42, metalness: 0.05, clearcoat: 0.55, clearcoatRoughness: 0.28 }),
    "Smoked Glass": new THREE.MeshPhysicalMaterial({ color: "#132A4A", roughness: 0.05, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 0.62, envMapIntensity: 1.5, depthWrite: false }),
    "Antenna": shell("#0B1220", 0.5),
  };
  return { materials, textures: [grain, board] };
}

/** Model materials that keep their own setup but carry a teal tint: shift them to the AirPairy blues. */
const RETINT = {
  "WAN Insert": { color: "#1D4ED8" },
  "LED Signal": { emissive: "#5EEAD4" },
  "Aluminium": { color: "#8E9BAE" },
  "Trim": { color: "#A3B1C4" },
  "Tin Shield": { color: "#9AA5B4" },
  "Die Lid": { color: "#6F7C8F" },
};

/** Soft contact shadow: a small blurred disc, sized to the model once it loads.
 *  Kept tight so it never reaches the canvas edge and reads as a slab. */
function contactShadow() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d");
  const g = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(11,31,54,0.34)");
  g.addColorStop(0.5, "rgba(11,31,54,0.14)");
  g.addColorStop(1, "rgba(11,31,54,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.visible = false;
  return mesh;
}

export function initScene(canvas, track, { reduced = false, onReady = () => {}, onError = () => {} } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch (error) {
    onError(error);
    return { dispose() {} };
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0.9, 11);

  const light = new THREE.DirectionalLight(0xffffff, 1.15);
  light.position.set(-3.5, 7, 4);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.bias = -0.0004;
  light.shadow.normalBias = 0.02;
  light.shadow.radius = 5;
  const sc = light.shadow.camera;
  sc.left = -6; sc.right = 6; sc.top = 6; sc.bottom = -6; sc.near = 1; sc.far = 20;
  scene.add(light);
  const shadow = contactShadow();
  scene.add(shadow);

  const spin = new THREE.Group();
  const inner = new THREE.Group();
  inner.rotation.x = -Math.PI / 2;
  spin.add(inner);
  spin.rotation.set(0.46, -0.62, 0);
  scene.add(spin);

  const invalidate = () => renderer.render(scene, camera);

  // Shadow footprint measured from the assembled model, in spin-local units.
  let footprint = null;
  function placeShadow() {
    if (!footprint) return;
    const k = spin.scale.x;
    shadow.scale.set(footprint.w * k * 1.2, footprint.d * k * 2.6, 1);
    shadow.position.set(0, spin.position.y + footprint.bottom * k - 0.45 * k, 0.6 * k);
    shadow.visible = true;
  }

  function fit() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // World-space viewport at z=0: camera sits 11 units out at fov 30.
    const vh = 2 * Math.tan(THREE.MathUtils.degToRad(15)) * 11;
    const vw = vh * (w / h);
    // Leave room for the exploded state: antennas and the lifted lid need headroom.
    const scale = Math.min(vw / 11.6, vh / 10.4);
    spin.scale.setScalar(scale);
    spin.position.y = 0.25 * scale;
    placeShadow();
    invalidate();
  }
  window.addEventListener("resize", fit);
  fit();

  // Studio environment for reflections — same HDRI the app uses.
  new HDRLoader().load(HDR_URL, (tex) => {
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromEquirectangular(tex).texture;
    tex.dispose();
    pmrem.dispose();
    invalidate();
  });

  const surfaces = surfaceMaterials();
  new GLTFLoader().load(MODEL_URL, (gltf) => {
    const model = gltf.scene;
    model.traverse((node) => {
      if (!node.isMesh) return;
      node.castShadow = true;
      node.receiveShadow = true;
      const name = node.material.name;
      if (surfaces.materials[name]) {
        node.material.dispose();
        node.material = surfaces.materials[name];
      } else if (RETINT[name] && node.material.isMeshStandardMaterial) {
        if (RETINT[name].color) node.material.color.set(RETINT[name].color);
        if (RETINT[name].emissive) node.material.emissive.set(RETINT[name].emissive);
      }
    });
    inner.add(model);
    spin.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const k = spin.scale.x;
    footprint = {
      w: (box.max.x - box.min.x) / k,
      d: (box.max.z - box.min.z) / k * 0.55,
      bottom: (box.min.y - spin.position.y) / k,
    };
    placeShadow();
    invalidate();

    gsap.registerPlugin(ScrollTrigger);
    if (reduced) {
      model.children.forEach((mesh) => { mesh.position.z = (mesh.userData.explode ?? 0) * 0.5; });
      invalidate();
    } else {
      const timeline = gsap.timeline({
        defaults: { ease: "none", duration: 1 },
        scrollTrigger: { trigger: track, start: "top top", end: "bottom bottom", scrub: 1.2 },
        onUpdate: invalidate,
      });
      model.children.forEach((mesh) => {
        const travel = mesh.userData.explode;
        if (travel !== undefined) timeline.to(mesh.position, { z: mesh.position.z + travel }, 0);
      });
      timeline.to(spin.rotation, { y: 0.5, x: 0.22 }, 0);
    }
    onReady();
  }, undefined, (error) => onError(error));

  return {
    dispose() {
      window.removeEventListener("resize", fit);
      renderer.dispose();
    },
  };
}
