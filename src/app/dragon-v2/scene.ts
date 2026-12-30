import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { allLayers, groups, type Layer, type View } from "./panel";
import { contour, satin } from "./shading";

const unit = 0.00225;
export const views = {
  front: { a: 0, x: 0, z: 431, h: 907, w: 560, cx: 340, cy: 441 },
  angle: { a: 35, x: 25, z: 431, h: 907, w: 560, cx: 340, cy: 441 },
  side: { a: 90, x: 50, z: 431, h: 907, w: 440, cx: 901, cy: 441 },
  back: { a: 180, x: 0, z: 431, h: 907, w: 560, cx: 1426, cy: 441 },
  face: { a: 0, x: 0, z: 773, h: 205, w: 168, cx: 334, cy: 355 },
  shoes: { a: 0, x: 0, z: 85, h: 221, w: 240, cx: 340, cy: 787 },
  faceAngle: { a: 30, x: 1, z: 773, h: 205, w: 183, cx: 900, cy: 355 },
  profile: { a: 90, x: 8, z: 773, h: 205, w: 168, cx: 1432, cy: 355 },
};
export type Lens = keyof typeof views;
export function lens(view: View, portraits: boolean): Lens {
  if (!portraits || view === "back" || view === "shoes") return view;
  return view === "angle" ? "faceAngle" : view === "side" ? "profile" : "face";
}

// Preserve the image-space proportions of the two orthographic model sheets.
export function registration(shot: Lens, w: number, h: number) {
  const v = views[shot];
  const portrait = ["face", "faceAngle", "profile"].includes(shot);
  const pixels = Math.min(h / v.h, w / v.w);
  // Face camera pixels come from the modeling grid (3.95 vertical and
  // 3.73 horizontal per model unit). Keep the artwork uniformly scaled.
  return {
    v,
    portrait,
    pixels,
    imageScale: pixels / (portrait ? 3.93 : 1),
    crop: portrait ? 560 : shot === "side" ? 416 : 550,
    // Adjacent hair tips occupy the left edge of the profile crop.
    trimLeft: shot === "profile" ? 59 : 0,
  };
}

function release(group: T.Object3D) {
  const geometries = new Set<T.BufferGeometry>(),
    materials = new Set<T.Material>(),
    skeletons = new Set<T.Skeleton>(),
    textures = new Set<T.Texture>();
  group.traverse((node) => {
    if (!(node instanceof T.Mesh)) return;
    if (node instanceof T.SkinnedMesh) skeletons.add(node.skeleton);
    geometries.add(node.geometry);
    const list: T.Material[] = Array.isArray(node.material) ? node.material : [node.material];
    for (const m of list) {
      materials.add(m);
      for (const item of Object.values(m)) if (item instanceof T.Texture) textures.add(item);
    }
  });
  skeletons.forEach((s) => s.dispose());
  geometries.forEach((g) => g.dispose());
  textures.forEach((t) => t.dispose());
  materials.forEach((m) => m.dispose());
}

export async function createScene(
  host: HTMLElement,
  bytes: () => Promise<ArrayBuffer>,
  signal: AbortSignal,
  changed: () => void,
  failed: (why: string) => void,
) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-label", "可旋转、缩放的白龙娘三维模型");
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: false,
    powerPreference: "high-performance",
  });
  if (!gl) throw new Error("WebGL 不可用");
  const renderer = new T.WebGLRenderer({ context: gl, canvas, alpha: true });
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const software =
    !!info && /swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  renderer.shadowMap.enabled = !software;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.setClearColor(0x000000, 0);
  const finish = contour(renderer, software);
  const scene = new T.Scene();
  const sun = new T.DirectionalLight();
  sun.castShadow = true;
  const smallDevice =
    matchMedia("(pointer: coarse)").matches ||
    /Intel|Iris|UHD|Mali|Adreno/i.test(
      info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "",
    );
  const shadowSize = smallDevice ? 1536 : 2048;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  Object.assign(sun.shadow.camera, {
    near: 0.3,
    far: 6.5,
    left: -1.23,
    right: 1.23,
    top: 1.23,
    bottom: -1.23,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.00013;
  sun.shadow.normalBias = 0.0016;
  sun.shadow.radius = 3;
  sun.shadow.intensity = 0.64;
  sun.target.position.set(0, 0.98, 0);
  scene.add(sun, sun.target);
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 9);
  const controls = new OrbitControls(cam, canvas);
  controls.minZoom = 0.18;
  controls.maxZoom = 33;
  controls.rotateSpeed = 0.68;
  controls.zoomSpeed = 1.1;
  controls.zoomToCursor = true;
  controls.minPolarAngle = 0.23;
  controls.maxPolarAngle = 2.18;
  controls.enableDamping = false;
  const lightDir = new T.Vector3(-0.44, 0.57, 0.8).normalize().multiplyScalar(3);
  const layers = new Map<Layer, T.Mesh[]>();
  let mixer: T.AnimationMixer | undefined;
  let resizeW = 1,
    resizeH = 1,
    disposed = false;
  let lastActive = false,
    showFloor = true;
  let playing = false,
    moving = false,
    restore = 0,
    pending = 0,
    lastRatio = 0;
  const hostPage = host.closest<HTMLElement>(".starlit")!;
  function resolution() {
    // The same rig, shaders and model remain live at every resolution.
    // Return to the high-resolution surface for idle inspection and stepping.
    const active = playing || moving;
    const area = resizeW * resizeH;
    const idle = software
      ? Math.min(1.24, devicePixelRatio)
      : Math.max(1.45, Math.min(2.5, devicePixelRatio));
    const running = software
      ? 0.88
      : smallDevice
        ? Math.max(1, Math.min(1.85, devicePixelRatio))
        : Math.max(1.18, Math.min(2, devicePixelRatio));
    const budget = active
      ? software
        ? 580000
        : smallDevice
          ? 1340000
          : 2520000
      : software
        ? 1350000
        : 4200000;
    const ratio = Math.min(active ? running : idle, Math.sqrt(budget / area));
    if (
      lastActive !== active ||
      lastRatio !== ratio ||
      canvas.width !== Math.floor(resizeW * ratio) ||
      canvas.height !== Math.floor(resizeH * ratio)
    ) {
      lastActive = active;
      lastRatio = ratio;
      renderer.setPixelRatio(ratio);
      renderer.setSize(resizeW, resizeH, false);
      finish.resize(canvas.width, canvas.height, active);
    }
  }
  function startOrbit() {
    if (disposed) return;
    clearTimeout(restore);
    moving = true;
    changed();
  }
  function finishOrbit() {
    clearTimeout(restore);
    restore = window.setTimeout(() => {
      if (disposed) return;
      moving = false;
      if (!playing) {
        resolution();
        render();
      }
    }, 155);
  }
  controls.addEventListener("start", startOrbit);
  controls.addEventListener("end", finishOrbit);
  const floor = host.parentElement!.querySelector<HTMLElement>(".sl-floor")!;
  function render() {
    if (disposed || signal.aborted || renderer.getContext().isContextLost()) return;
    if (pending) {
      cancelAnimationFrame(pending);
      pending = 0;
    }
    resolution();
    sun.position.copy(lightDir).applyQuaternion(cam.quaternion).add(sun.target.position);
    finish.render(scene, cam);
  }
  function updateCamera() {
    if (disposed) return;
    const ground = new T.Vector3(0, 0, 0).project(cam);
    hostPage.classList.toggle("sl-detail", cam.zoom > 1.4 || Math.abs(ground.x) > 0.35);
    const width = (cam.zoom / (cam.right - cam.left)) * resizeW * 1.68;
    floor.hidden =
      !showFloor || ground.y < -1.02 || ground.y > 0.99 || controls.getPolarAngle() > 1.626;
    floor.style.width = width + "px";
    floor.style.left = (ground.x + 1) * 50 + "%";
    floor.style.top = (1 - ground.y) * 50 + "%";
    if (!pending && !playing) pending = requestAnimationFrame(render);
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    controls.removeEventListener("change", updateCamera);
    clearTimeout(restore);
    cancelAnimationFrame(pending);
    controls.removeEventListener("start", startOrbit);
    controls.removeEventListener("end", finishOrbit);
    controls.dispose();
    mixer?.stopAllAction();
    if (mixer) mixer.uncacheRoot(mixer.getRoot());
    sun.shadow.dispose();
    release(scene);
    finish.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }
  signal.addEventListener("abort", dispose, { once: true });
  canvas.addEventListener(
    "webglcontextlost",
    () => {
      if (!disposed) failed("图形上下文已丢失");
    },
    { signal },
  );
  try {
    const data = await bytes();
    signal.throwIfAborted();
    const gltf = await new GLTFLoader().parseAsync(data, "");
    if (disposed) {
      release(gltf.scene);
      signal.throwIfAborted();
    }
    const model = gltf.scene;
    const clip = T.AnimationClip.findByName(gltf.animations, "Walk") || gltf.animations[0];
    if (!clip) {
      release(model);
      throw new Error("模型缺少行走动作");
    }
    const previous = new Set<T.Material>();
    const pigments = new Map<string, T.Material>();
    let triangles = 0,
      meshes = 0;
    model.traverse((obj) => {
      if (!(obj instanceof T.Mesh)) return;
      obj.frustumCulled = false;
      obj.castShadow = !/_(light|ink|iris|gold|gem)\d*$/.test(obj.name);
      obj.receiveShadow = true;
      meshes++;
      triangles += (obj.geometry.index?.count ?? obj.geometry.attributes.position.count) / 3;
      const material = (base: T.Material) => {
        previous.add(base);
        const color = !!obj.geometry.attributes.color;
        const id = base.uuid + color;
        if (!pigments.has(id)) pigments.set(id, satin(base, color));
        return pigments.get(id)!;
      };
      obj.material = Array.isArray(obj.material)
        ? obj.material.map(material)
        : material(obj.material);
      const group = allLayers.find((layer) => groups[layer].test(obj.name));
      if (group) {
        if (!layers.has(group)) layers.set(group, []);
        layers.get(group)!.push(obj);
      }
    });
    previous.forEach((m) => m.dispose());
    scene.add(model);
    mixer = new T.AnimationMixer(model);
    const action = mixer.clipAction(clip);
    let walking = false;
    controls.addEventListener("change", updateCamera);
    host.append(canvas);
    canvas.dataset.triangles = String(triangles);
    canvas.dataset.meshes = String(meshes);
    canvas.dataset.materials = String(pigments.size);
    canvas.dataset.duration = String(clip.duration);
    canvas.dataset.joints = String(model.getObjectsByProperty("isBone", true).length);
    canvas.dataset.shadows = String(renderer.shadowMap.enabled);
    return {
      render,
      dispose,
      duration: clip.duration,
      playback(on: boolean) {
        playing = on;
      },
      hasGroup: (key: Layer) => layers.has(key),
      visible(key: Layer, on: boolean) {
        layers.get(key)?.forEach((node) => {
          node.visible = on;
        });
      },
      pose(progress: number | null) {
        if (progress === null) {
          if (walking) action.stop();
          walking = false;
        } else {
          if (!walking) action.reset().play();
          walking = true;
          mixer!.setTime(progress * clip.duration);
        }
        render();
      },
      resize(shot: Lens, reset: boolean) {
        const w = Math.max(1, host.clientWidth),
          h = Math.max(1, host.clientHeight);
        if (w !== resizeW || h !== resizeH) {
          resizeW = w;
          resizeH = h;
          resolution();
        }
        cam.left = -w / h;
        cam.right = w / h;
        if (reset) {
          const { v, pixels } = registration(shot, w, h);
          showFloor = shot !== "shoes";
          const foot = shot === "shoes" && !hostPage.classList.contains("sl-compare");
          const a = ((foot ? -19 : v.a) * Math.PI) / 180;
          cam.zoom = (2 * pixels) / (h * unit);
          controls.target
            .set(v.x * Math.cos(a), foot ? 67 : v.z, -v.x * Math.sin(a))
            .multiplyScalar(unit);
          cam.position
            .set(Math.sin(a), foot ? 0.16 : 0, Math.cos(a))
            .normalize()
            .multiplyScalar(4)
            .add(controls.target);
        }
        cam.updateProjectionMatrix();
        controls.update();
        cam.updateMatrixWorld();
        updateCamera();
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
