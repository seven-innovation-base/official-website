import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

import { preloadAvatarBytes, type AvatarProgress, type Character } from "./avatarBytes";

export type { Character } from "./avatarBytes";

/** 等待共享下载完成，同时允许调用方通过 AbortSignal 提前放弃等待 */
function raceAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}
export const gestures = {
  chibi: {
    Wave: "招手",
    Joy: "庆祝",
    Proud: "得意",
    Sleep: "困倦",
    Heart: "比心",
    Fly: "飞行",
    Portrait: "歪头",
  },
  pianist: { Curtsey: "提裙礼" },
};

// A small solid heart between the hands and glints that follow the jump.
function accents(group: T.Group) {
  const heart = new T.Shape();
  heart.moveTo(0, -0.058);
  heart.bezierCurveTo(-0.115, 0.012, -0.043, 0.089, 0, 0.035);
  heart.bezierCurveTo(0.043, 0.089, 0.115, 0.012, 0, -0.058);
  const love = new T.Mesh(
    new T.ExtrudeGeometry(heart, {
      depth: 0.014,
      bevelSize: 0.004,
      bevelThickness: 0.004,
      bevelSegments: 3,
    }),
    new T.MeshLambertMaterial({ color: 0xff6290 }),
  );
  love.position.set(0, 0.85, 0.247);
  const glint = new T.OctahedronGeometry(0.047);
  const gold = new T.MeshBasicMaterial({ color: 0xffcf62 });
  const sparks = Array.from({ length: 8 }, () => new T.Mesh(glint, gold));
  group.add(love, ...sparks);
  return {
    show(action: string, progress: number) {
      love.visible = action === "Heart";
      const strength = Math.sin(Math.PI * progress) ** 2;
      if (love.visible)
        love.scale.setScalar(Math.min(1, strength * 3) * (0.94 + 0.1 * Math.cos(progress * 32)));
      sparks.forEach((spark, i) => {
        spark.visible = action === "Joy";
        if (!spark.visible) return;
        const angle = (i / 8) * Math.PI * 2 + progress * 0.36;
        const r = 0.28 + 0.48 * progress;
        spark.position.set(
          Math.cos(angle) * r,
          1.12 + Math.sin(angle) * r * 0.63,
          0.04 + 0.19 * Math.sin(i * 3),
        );
        spark.scale.set(0.66, 1.54, 0.65).multiplyScalar(strength);
        spark.rotation.z = angle + progress * 6;
      });
    },
    dispose() {
      love.geometry.dispose();
      love.material.dispose();
      glint.dispose();
      gold.dispose();
    },
  };
}

// Both rigs plant opposite feet at 0 and 50% of Walk. Lengthen the short
// studio steps in the clip once, so faster travel doesn't just spin the legs faster.
const stepLength = { chibi: 0.43, pianist: 0.63 };
function extendWalk(model: T.Object3D, walk: T.AnimationClip, kind: Character) {
  const q = kind === "chibi";
  const extra = stepLength[kind] - (q ? 0.18 : 0.38);
  const tracks = walk.tracks.flatMap((track) => {
    const match = /^(Shin|Foot)(L|R|1|-1)\.position$/.exec(track.name);
    if (!match) return [];
    const bone = model.getObjectByName(match[1] + match[2]);
    if (!bone?.parent) return [];
    const side = match[2] === "L" || match[2] === "1" ? 0 : 0.5;
    return [{ track, bone, parent: bone.parent, side, values: [] as number[] }];
  });
  const sampler = new T.AnimationMixer(model);
  sampler.clipAction(walk).play();
  const times = Array.from({ length: 41 }, (_, i) => (i * walk.duration) / 40);
  const point = new T.Vector3();
  for (const time of times) {
    sampler.setTime(time);
    model.updateMatrixWorld(true);
    for (const { bone, parent, side, values } of tracks) {
      const phase = (time / walk.duration + side) % 1;
      // Constant speed on the floor, eased return during the swing.
      const offset = phase < 0.5 ? 0.5 - 2 * phase : 0.5 * Math.cos(2 * Math.PI * phase);
      point.setFromMatrixPosition(bone.matrixWorld);
      point.z += (offset * extra) / 2; // Split the extension between knee and ankle.
      parent.worldToLocal(point);
      values.push(point.x, point.y, point.z);
    }
  }
  sampler.stopAllAction();
  sampler.uncacheRoot(model);
  for (const { track, values } of tracks) {
    track.times = new Float32Array(times);
    track.values = new Float32Array(values);
  }
}

export async function loadAvatar(kind: Character, signal: AbortSignal, onProgress?: AvatarProgress) {
  // 模型已用 Meshopt 压缩，必须挂上本地解码器；未压缩的 GLB 同样可以正常解析
  const bytes = await raceAbort(preloadAvatarBytes(kind, onProgress), signal);
  signal.throwIfAborted();
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const { scene: model, animations } = await loader.parseAsync(bytes, "");
  const walk = animations.find((clip) => clip.name === "Walk");
  if (walk) extendWalk(model, walk, kind);
  const group = new T.Group();
  group.add(model);
  const mixer = new T.AnimationMixer(model);
  const actions = new Map(animations.map((clip) => [clip.name, mixer.clipAction(clip)]));
  const materials = new Set<T.Material>();
  const bones = new Set<T.Skeleton>();
  const geometries = new Set<T.BufferGeometry>();
  const sitWeight = { value: 0 };
  const blink = { value: 0 };
  const effect = kind === "chibi" ? accents(group) : null;
  // Keep the pale hair and silver dress distinct under both the warm office lights and daylight.
  model.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    if (o instanceof T.SkinnedMesh) bones.add(o.skeleton);
    geometries.add(o.geometry);
    o.frustumCulled = false;
    const cloth = kind === "chibi" && /^(Train|Drape|Jewellery)$/.test(o.name);
    const eyes = kind === "chibi" && o.name === "Gaze";
    const sleeve =
      kind === "pianist" &&
      /^(Digit|Palm|SkinSleeves|InnerCuff|Mantle)/.test(
        o.parent?.name.startsWith("Lunaria") ? o.name : (o.parent?.name ?? o.name),
      );
    if (cloth || eyes || sleeve) o.material = o.material.clone();
    const parts: T.Material[] = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of parts) {
      if (materials.has(m)) continue;
      materials.add(m);
      m.side = T.DoubleSide;
      m.customProgramCacheKey = () =>
        cloth ? "lap" : eyes ? "eyes" : sleeve ? "sleeve" : "avatar";
      m.onBeforeCompile = (shader) => {
        if (sleeve) {
          shader.uniforms.sitWeight = sitWeight;
          shader.vertexShader =
            "uniform float sitWeight;\n" +
            shader.vertexShader.replace(
              "#include <skinning_vertex>",
              `
            #include <skinning_vertex>
            transformed.y-=sitWeight*.071*smoothstep(.055,.29,transformed.z);
            `,
            );
        }
        // Keep the skirt over the thighs, then fold it over the front of the cushion.
        if (cloth) {
          shader.uniforms.sitWeight = sitWeight;
          shader.vertexShader =
            "uniform float sitWeight;\n" +
            shader.vertexShader.replace(
              "#include <skinning_vertex>",
              `
            #include <skinning_vertex>
            float fall=clamp(.585-position.y,0.,.6);
            float front=smoothstep(-.10,.095,position.z);
            float fold=mix(.315,.215,front);
            float lap=min(1.,fall/fold);
            float below=max(0.,fall-fold);
            vec3 seated=position;
            seated.z=position.z*mix(1.,.29,lap)+lap*mix(.245,.30,front)+below*.145;
            seated.y=.585+position.z*lap*.44+lap*.008-below*.93;
            seated.x*=1.+.12*lap;
            transformed=mix(transformed,seated,sitWeight*smoothstep(0.,.034,fall));`,
            );
        }
        if (eyes) {
          shader.uniforms.blink = blink;
          shader.vertexShader =
            "uniform float blink;\n" +
            shader.vertexShader.replace(
              "#include <begin_vertex>",
              `
            #include <begin_vertex>
            float curve=abs(abs(position.x)-.066);
            if(position.y<1.010){
              transformed.y=mix(position.y,.968+curve*.19+(position.y-.969)*.074,blink);
              transformed.z+=blink*.002;
            }`,
            );
        }
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          `
          float lightness=dot(normal, normalize(vec3(-.36,.72,.65)));
          vec3 pigment=mix(vec3(.73,.66,.82),vec3(.97,.955,1.),smoothstep(-.35,.16,lightness));
          pigment+=vec3(.035)*smoothstep(.52,.93,lightness);
          pigment*=mix(.79,1.,smoothstep(.0,.26,abs(normal.z)));
          outgoingLight=mix(diffuseColor.rgb*pigment,outgoingLight,.18);
          #include <opaque_fragment>`,
        );
      };
    }
  });
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader:
      "varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader:
      "varying vec2 p;void main(){gl_FragColor=vec4(.055,.045,.09,.42*(1.-smoothstep(.01,.49,length(p-.5))));}",
  });
  const shadow = new T.Mesh(new T.PlaneGeometry(0.87, 0.62), mat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  group.add(shadow);
  let current: T.AnimationAction | undefined;
  let pose = "";
  function play(name: string, rate = 1) {
    const next = actions.get(name);
    if (!next) return;
    if (current !== next) {
      const fade = name === "Sit" || pose === "Sit" ? 0.36 : 0.18;
      current?.fadeOut(fade);
      next.reset();
      if (current) next.fadeIn(fade);
      next.play();
      current = next;
      pose = name;
    }
    next.timeScale = rate;
  }
  play("Idle");
  mixer.update(0.01);
  return {
    group,
    kind,
    height: kind === "chibi" ? 1.36 : 1.81,
    duration(name: string) {
      return actions.get(name)?.getClip().duration ?? 0;
    },
    update(dt: number, action: string, speed: number, seatHeight: number, fast: boolean) {
      const q = kind === "chibi";
      const flight = q && fast;
      const name = seatHeight
        ? "Sit"
        : speed > 0.001
          ? flight
            ? "Fly"
            : "Walk"
          : action || "Idle";
      const walking = name === "Walk" && walk;
      play(name, walking ? (speed * walking.duration) / (2 * stepLength[kind]) : 1);
      const before = current?.time ?? 0;
      mixer.update(dt);
      const sit = actions.get("Sit");
      sitWeight.value = sit?.isRunning() ? sit.getEffectiveWeight() : 0;
      const progress = current ? current.time / current.getClip().duration : 0;
      effect?.show(name, progress);
      const phase = mixer.time % 4.35;
      blink.value = Math.max(
        T.MathUtils.clamp(1 - Math.abs(phase - 3.8) / 0.105, 0, 1),
        name === "Sleep" ? Math.sin(Math.PI * progress) ** 0.5 : 0,
      );
      // The bench in the source seated pose was 55 cm high. Keep the pelvis on the current cushion.
      model.position.y = T.MathUtils.damp(
        model.position.y,
        seatHeight ? seatHeight - (q ? 0.505 : 0.55) : 0,
        15,
        dt,
      );
      shadow.visible = !seatHeight;
      group.userData.pose = pose;
      // Detect both heel strikes, including a frame that wraps past the loop end.
      return (
        !!walking &&
        !!current &&
        (current.time < before || (before < walking.duration / 2 && progress >= 0.5))
      );
    },
    dispose() {
      group.removeFromParent();
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
      effect?.dispose();
      geometries.forEach((g) => g.dispose());
      bones.forEach((b) => b.dispose());
      materials.forEach((m) => m.dispose());
      shadow.geometry.dispose();
      mat.dispose();
    },
  };
}
export type Avatar = Awaited<ReturnType<typeof loadAvatar>>;
