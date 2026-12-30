"use client";
import { useEffect, useRef, useState } from "react";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import "./studio.css";

const views = ["正面", "侧面", "背面", "面部", "斜侧", "脚步"];
function StarDial() {
  return (
    <svg aria-hidden="true" className="dial" viewBox="0 0 760 760">
      <g transform="translate(380 340)" stroke="#fad69d" strokeOpacity=".26" fill="none">
        {[250, 255, 322].map((r) => (
          <circle key={r} r={r} />
        ))}
        {Array.from({ length: 144 }, (_, i) => (
          <path key={i} transform={`rotate(${i * 2.5})`} d={i % 6 ? "M255 0h3" : "M255 0h11"} />
        ))}
        {Array.from({ length: 12 }, (_, i) => (
          <path
            key={i}
            transform={`rotate(${i * 30}) translate(322 0) rotate(${-i * 30})`}
            fill="#e8c088"
            d="M0 -10L2 -2 6 0 2 2 0 10 -2 2 -6 0 -2 -2Z"
          />
        ))}
      </g>
    </svg>
  );
}
export default function Dragon() {
  const host = useRef<HTMLDivElement>(null),
    video = useRef<HTMLVideoElement>(null);
  const [fallback, setFallback] = useState(false),
    [ready, setReady] = useState(false),
    [playing, setPlaying] = useState(true),
    [rate, setRate] = useState(1),
    [view, setView] = useState(0);
  const motion = useRef({ playing: true, rate: 1 }),
    look = useRef((i: number) => {
      void i;
    });
  useEffect(() => {
    motion.current = { playing, rate };
    if (video.current) {
      video.current.playbackRate = rate;
      if (playing) void video.current.play().catch(() => {});
      else video.current.pause();
    }
  }, [playing, rate, fallback]);
  useEffect(() => {
    const div = host.current!;
    const el = document.createElement("canvas");
    const context = el.getContext("webgl2", {
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
    if (!context) {
      setFallback(true);
      return;
    }
    const renderer = new T.WebGLRenderer({ canvas: el, context, alpha: true, antialias: true });
    div.append(el);
    const info = context.getExtension("WEBGL_debug_renderer_info");
    const software =
      info && /swiftshader|llvmpipe/i.test(context.getParameter(info.UNMASKED_RENDERER_WEBGL));
    renderer.shadowMap.enabled = !software;
    renderer.shadowMap.type = T.PCFShadowMap;
    const scene = new T.Scene(),
      cam = new T.PerspectiveCamera(30, 1, 0.075, 60);
    const controls = new OrbitControls(cam, el);
    controls.enableDamping = true;
    controls.minDistance = 0.48;
    controls.maxDistance = 14;
    controls.maxPolarAngle = 1.74;
    controls.addEventListener("start", () => setView(-1));
    let dead = false,
      frame = 0;
    let preset = 0;
    let dirty = true;
    controls.addEventListener("start", () => {
      preset = -1;
    });
    function resize() {
      dirty = true;
      renderer.setPixelRatio(Math.min(1.6, devicePixelRatio));
      renderer.setSize(div.clientWidth, div.clientHeight);
      cam.aspect = div.clientWidth / div.clientHeight;
      cam.updateProjectionMatrix();
      if (preset >= 0) look.current(preset);
    }
    look.current = (i) => {
      dirty = true;
      preset = i;
      const close = i === 3,
        feet = i === 5;
      const d =
        (close ? 1.55 : feet ? 1.98 : 4.95) * Math.max(1, (close ? 0.79 : 0.73) / cam.aspect);
      const angle = [0, Math.PI / 2, Math.PI, 0, 0.69, -0.94][i];
      const y = close ? 1.645 : feet ? 0.32 : 0.954;
      controls.target.set(0, y, 0);
      cam.position.set(
        d * Math.sin(angle),
        y + (close ? 0.013 : feet ? 0.22 : 0.31),
        d * Math.cos(angle),
      );
      controls.update();
      setView(i);
    };
    resize();

    const obs = new ResizeObserver(resize);
    obs.observe(div);
    scene.add(new T.HemisphereLight(0xfff8ff, 0xffdeed, 1.51));
    for (const [x, y, z, c, p] of [
      [-2, 4, 3, 0xfff0d9, 1.59],
      [2, 1, 2, 0xcdbfff, 0.63],
      [1, 3, -3, 0xb3dfff, 2.9],
    ]) {
      const l = new T.DirectionalLight(c, p);
      l.position.set(x, y, z);
      if (x === -2) {
        l.target.position.set(0, 1, 0);
        scene.add(l.target);
        l.castShadow = true;
        l.shadow.mapSize.set(1024, 1024);
        Object.assign(l.shadow.camera, {
          near: 1,
          far: 8,
          left: -1.36,
          right: 1.36,
          top: 1.36,
          bottom: -1.36,
        });
        l.shadow.camera.updateProjectionMatrix();
        l.shadow.normalBias = 0.003;
        l.shadow.bias = -0.00025;
        l.shadow.radius = 3;
        l.shadow.intensity = 0.46;
      }
      scene.add(l);
    }
    for (const radius of [0.72, 0.75, 0.97, 1]) {
      const circle = new T.Mesh(
        new T.RingGeometry(radius - 0.003, radius, 128),
        new T.MeshBasicMaterial({
          color: 0xdec69a,
          side: T.DoubleSide,
          transparent: true,
          opacity: 0.65,
        }),
      );
      circle.rotation.x = -Math.PI / 2;
      scene.add(circle);
    }
    const shadow = document.createElement("canvas");
    shadow.width = shadow.height = 256;
    const ctx = shadow.getContext("2d")!,
      grad = ctx.createRadialGradient(128, 128, 2, 128, 128, 128);
    grad.addColorStop(0, "#0c0615ee");
    grad.addColorStop(1, "#0c061500");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    const contact = new T.Mesh(
      new T.PlaneGeometry(1.5, 1.4),
      new T.MeshBasicMaterial({
        map: new T.CanvasTexture(shadow),
        transparent: true,
        depthWrite: false,
      }),
    );
    contact.rotation.x = -Math.PI / 2;
    contact.position.z = -0.09;
    scene.add(contact);
    const lose = () => {
      if (!dead) {
        cancelAnimationFrame(frame);
        setFallback(true);
      }
    };
    el.addEventListener("webglcontextlost", lose);
    function dispose(obj: T.Object3D) {
      obj.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          o.material.map?.dispose();
          o.material.dispose();
        }
      });
    }
    new GLTFLoader().load(
      "/dragon/white.glb",
      ({ scene: model, animations }) => {
        if (dead) {
          dispose(model);
          return;
        }
        model.traverse((o) => {
          if (o instanceof T.Mesh) {
            o.material.side = T.DoubleSide;
            o.frustumCulled = false;
            o.castShadow = true;
            o.receiveShadow = !["locks", "glint", "moon", "makeup"].includes(o.material.name);
            if (["glint", "makeup", "locks", "brocade", "moon"].includes(o.material.name)) {
              o.material.metalness = 0;
              o.material.roughness = 0.72;
            }
          }
        });
        scene.add(model);
        const mixer = new T.AnimationMixer(model);
        const clip = animations[0];
        mixer.clipAction(clip).play();
        controls.addEventListener("change", () => {
          dirty = true;
        });
        const bar = div.querySelector("input")!;
        bar.oninput = () => {
          dirty = true;
          motion.current.playing = false;
          mixer.setTime(+bar.value * clip.duration);
          setPlaying(false);
        };
        let last = performance.now();
        function tick(now: number) {
          const dt = (now - last) / 1000;
          last = now;
          if (motion.current.playing) {
            mixer.update(dt * motion.current.rate);
            bar.value = String((mixer.time % clip.duration) / clip.duration);
          }
          controls.update();
          if (dirty || motion.current.playing) {
            renderer.render(scene, cam);
            dirty = false;
          }
          frame = requestAnimationFrame(tick);
        }
        tick(last);
        setReady(true);
      },
      undefined,
      lose,
    );
    return () => {
      dead = true;
      obs.disconnect();
      cancelAnimationFrame(frame);
      controls.dispose();
      scene.traverse((o) => {
        if (o instanceof T.DirectionalLight) o.shadow.dispose();
      });
      dispose(scene);
      el.removeEventListener("webglcontextlost", lose);
      el.remove();
      renderer.dispose();
    };
  }, []);
  return (
    <div className="dragon">
      <div ref={host} className="stage">
        {!fallback && view >= 0 && view !== 3 && view !== 5 && <StarDial />}
        {fallback && <video ref={video} muted autoPlay loop playsInline src="/dragon/walk.mp4" />}
        <input
          aria-label="行走周期"
          type="range"
          min="0"
          max="1"
          step=".001"
          defaultValue="0"
          hidden={fallback}
        />
      </div>
      <header>
        <small>✧　CHARACTER STUDY　 /　 02</small>
        <h1>GPT 白龙娘</h1>
        <p>
          {fallback
            ? "视频预览 · 交互模型加载失败"
            : ready
              ? "拖动旋转　·　滚轮缩放　·　右键平移"
              : "正在载入角色模型…"}
        </p>
      </header>
      {!fallback && (
        <nav>
          {views.map((v, i) => (
            <button key={v} aria-pressed={view === i} onClick={() => look.current(i)}>
              {v}
            </button>
          ))}
        </nav>
      )}
      <div className="play">
        <button onClick={() => setPlaying(!playing)}>{playing ? "Ⅱ　暂停" : "▶　行走"}</button>
        {[0.5, 1, 1.5].map((r) => (
          <button key={r} aria-pressed={r === rate} onClick={() => setRate(r)}>
            {r}×
          </button>
        ))}
      </div>
    </div>
  );
}
