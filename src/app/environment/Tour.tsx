"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import * as T from "three";
import { buildRoom, exhibits, exhibitPhotos, type Seat } from "./room";
import { gestures, loadAvatar, type Avatar, type Character } from "./avatar";
import { preloadAvatarBytes } from "./avatarBytes";
import { softwareRenderer } from "./software";
import SoundPlayer from "./SoundPlayer";
import { createFootsteps } from "./footsteps";
import "./tour.css";

const stops = ["305 入口", "工位区", "窗边", "会议室", "沙发区", "荣誉柜"];
const photos = ["studio", "studio", "window", "shelves", "shelves", "plaques"];
// x,z, camera heading, first-person pitch
const poses = [
  [-5.67, 6.18, 0.035, 0.04],
  [-3.62, 2.3, -0.78, -0.18],
  [-2.8, -3.85, -2.15, -0.36],
  [6.12, 1.48, -1.07, -0.14],
  [7.15, 3.02, Math.PI, -0.33],
  [9.56, -0.69, -Math.PI / 2, 0.018],
];
type View = Character | "first";
const views: [View, string][] = [
  ["first", "第一人称"],
  ["chibi", "Q版白龙娘"],
  ["pianist", "白龙娘"],
];
// Metres per second, walking and with Shift held.
const speeds = { chibi: [1.6, 3.6], pianist: [1.92, 2.85], first: [2.45, 4.1] };
const blocked = (walls: number[][], x: number, z: number) =>
  walls.some(
    ([cx, cz, w, d, c, s]) =>
      Math.abs((x - cx) * c - (z - cz) * s) < w && Math.abs((x - cx) * s + (z - cz) * c) < d,
  );
function wrap(a: number) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

interface Controls {
  jump: (i: number) => void;
  select: (v: View) => void;
  act: (a: string) => void;
  sit: () => void;
  face: () => void;
  inspect: (id: number) => void;
}

export default function Tour() {
  const canvas = useRef<HTMLCanvasElement>(null),
    modal = useRef<HTMLDialogElement>(null);
  const controls = useRef<Controls | null>(null),
    stepVolume = useRef(0.15),
    stick = useRef({ x: 0, y: 0 });
  const [active, setActive] = useState(1),
    [focus, setFocus] = useState(0),
    [detail, setDetail] = useState(0),
    [software, setSoftware] = useState(false),
    [locked, setLocked] = useState(false),
    [view, setView] = useState<View>("chibi"),
    [notice, setNotice] = useState("正在加载 Q 版白龙娘…"),
    [seat, setSeat] = useState(""),
    [seated, setSeated] = useState(false),
    [menu, setMenu] = useState(false),
    [action, setAction] = useState("");
  useEffect(() => {
    const el = canvas.current!,
      dialog = modal.current!;
    let renderer: T.WebGLRenderer | undefined;
    if (!software) {
      try {
        const context =
          el.getContext("webgl2", { antialias: true }) ??
          el.getContext("webgl2", { antialias: false });
        if (!context) {
          setSoftware(true);
          return;
        }
        renderer = new T.WebGLRenderer({ canvas: el, context });
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.autoUpdate = false;
        renderer.shadowMap.needsUpdate = true;
      } catch {
        setSoftware(true);
        return;
      }
    }
    const scene = new T.Scene(),
      cam = new T.PerspectiveCamera(60, 1, 0.035, 48);
    scene.background = new T.Color("#e6e4da");
    const controller = new AbortController(),
      options = { signal: controller.signal };
    const footsteps = createFootsteps();
    let stepProgress = 0;
    let dirty = true,
      frame = 0,
      last = performance.now(),
      yaw = 0,
      pitch = 0,
      elevation = 0.29,
      distance = 1.85,
      facing = 0,
      near = 0,
      refineAt = Infinity,
      gesture = "",
      remaining = 0,
      rest = 0;
    const room = buildRoom(scene, () => {
      dirty = true;
    });
    const cpu = software ? softwareRenderer(el, scene) : undefined;
    const keys = new Set<string>(),
      ray = new T.Raycaster(),
      player = new T.Vector3(),
      target = new T.Vector3();
    let actor: Avatar | undefined,
      lastKind: Character = "chibi";
    let alive = true;
    let selectSeq = 0;
    let cancelPrefetch: (() => void) | undefined;
    const avatars = new Map<Character, Avatar>();
    const pending = new Map<Character, Promise<Avatar>>();
    const pendingControllers = new Map<Character, AbortController>();
    let sitting: Seat | undefined, candidate: Seat | undefined;
    let previousCamera = { yaw, elevation, distance };
    let petIndex = 0;
    const clamp = T.MathUtils.clamp;
    function resize() {
      renderer?.setPixelRatio(Math.min(devicePixelRatio, 1.55));
      cpu?.setSize(el.clientWidth, el.clientHeight);
      renderer?.setSize(el.clientWidth, el.clientHeight, false);
      cam.aspect = el.clientWidth / el.clientHeight;
      cam.updateProjectionMatrix();
      dirty = true;
    }
    function clearInput() {
      keys.clear();
      stepProgress = 0;
      stick.current = { x: 0, y: 0 };
    }
    function face() {
      if (actor) {
        yaw = facing;
        elevation = 0.11;
        distance = 1.64;
        dirty = true;
      }
    }
    function act(name: string) {
      if (!actor || sitting) return;
      gesture = name;
      setAction(name);
      remaining = actor.duration(name);
      rest = 0;
      if (name) {
        clearInput();
        facing = yaw;
        setMenu(false);
      }
    }
    function leaveSeat() {
      if (!sitting) return;
      sitting = undefined;
      ({ yaw, elevation, distance } = previousCamera);
      setSeated(false);
      facing = yaw + Math.PI;
      dirty = true;
    }
    function sit(at = candidate) {
      if (sitting) {
        leaveSeat();
        return;
      }
      if (!actor || !at || !reachable(at)) return;
      clearInput();
      act("");
      setMenu(false);
      sitting = at;
      facing = at.yaw;
      previousCamera = { yaw, elevation, distance };
      setSeated(true);
      // Sit at the seat anchor while keeping the last walkable position for standing up.
      yaw = at.yaw + (at.kind === "沙发" ? 0.22 : 1.38);
      elevation = at.kind === "沙发" ? 0.13 : 0.28;
      distance = 1.62;
      if (document.pointerLockElement === el) document.exitPointerLock();
      dirty = true;
    }
    function avatarLabel(kind: Character) {
      return kind === "chibi" ? "Q 版白龙娘" : "白龙娘";
    }
    function onAvatarProgress(kind: Character) {
      return (loaded: number, total: number) => {
        if (!alive) return;
        const percent = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
        setNotice(
          percent > 0 && percent < 100
            ? `正在加载${avatarLabel(kind)}… ${percent}%`
            : `正在加载${avatarLabel(kind)}…`,
        );
      };
    }
    function obtainAvatar(kind: Character) {
      const cached = avatars.get(kind);
      if (cached) return Promise.resolve(cached);
      const existing = pending.get(kind);
      if (existing) return existing;
      const controller = new AbortController();
      pendingControllers.set(kind, controller);
      const task = loadAvatar(kind, controller.signal).then(
        (next) => {
          pending.delete(kind);
          pendingControllers.delete(kind);
          if (!alive || controller.signal.aborted) {
            next.dispose();
            throw new DOMException("Aborted", "AbortError");
          }
          avatars.set(kind, next);
          return next;
        },
        (error) => {
          pending.delete(kind);
          pendingControllers.delete(kind);
          throw error;
        },
      );
      pending.set(kind, task);
      return task;
    }
    function detachActor() {
      if (!actor) return;
      actor.group.removeFromParent();
      actor = undefined;
    }
    function disposeAvatars() {
      pendingControllers.forEach((controller) => controller.abort());
      pendingControllers.clear();
      pending.clear();
      avatars.forEach((avatar) => avatar.dispose());
      avatars.clear();
      actor = undefined;
    }
    function prefetchOther(done: Character) {
      const other: Character = done === "chibi" ? "pianist" : "chibi";
      if (!alive || avatars.has(other) || pending.has(other)) return;
      const nav = navigator as Navigator & {
        connection?: { saveData?: boolean };
        deviceMemory?: number;
      };
      // 开启省流量或内存很小的设备不做后台预取
      if (nav.connection?.saveData || (nav.deviceMemory ?? 8) < 4) return;
      const run = () => {
        if (!alive || avatars.has(other) || pending.has(other)) return;
        obtainAvatar(other).catch(() => {});
      };
      const ric = window.requestIdleCallback as
        | ((cb: () => void, options?: { timeout: number }) => number)
        | undefined;
      if (ric) {
        const id = ric(run, { timeout: 2500 });
        cancelPrefetch = () => window.cancelIdleCallback(id);
      } else {
        const id = window.setTimeout(run, 800);
        cancelPrefetch = () => window.clearTimeout(id);
      }
    }
    async function select(v: View) {
      if (software) return;
      const token = ++selectSeq;
      setMenu(false);
      setAction("");
      gesture = "";
      remaining = 0;
      if (v === "first") {
        leaveSeat();
        detachActor();
        setSeat("");
        candidate = undefined;
        setView("first");
        setNotice("");
        dirty = true;
        return;
      }
      if (actor?.kind === v) {
        setView(v);
        setNotice("");
        return;
      }
      setView(v);
      const cached = avatars.get(v);
      if (!cached) setNotice("正在加载" + avatarLabel(v) + "…");
      const progress = onAvatarProgress(v);
      if (!cached) void preloadAvatarBytes(v, progress).catch(() => {});
      let next: Avatar;
      try {
        next = cached ?? (await obtainAvatar(v));
      } catch {
        if (!alive || token !== selectSeq) return;
        setView(actor?.kind ?? "first");
        setNotice("角色加载失败，请重新选择");
        dirty = true;
        return;
      }
      if (!alive || token !== selectSeq) return;
      if (actor === next) {
        setView(v);
        setNotice("");
        return;
      }
      if (!actor) facing = yaw;
      detachActor();
      actor = next;
      scene.add(next.group);
      lastKind = v;
      rest = 0;
      setNotice("");
      dirty = true;
      prefetchOther(v);
    }
    function jump(i: number) {
      const [x, z, a, b] = poses[i];
      leaveSeat();
      clearInput();
      act("");
      setMenu(false);
      player.set(x, 0, z);
      yaw = a;
      pitch = b;
      elevation = i === 1 ? 0.14 : 0.27;
      distance = 1.75;
      facing = yaw;
      cam.fov = 60;
      cam.updateProjectionMatrix();
      dirty = true;
      near = 0;
      setFocus(0);
      updateSeats();
      setActive(i);
    }
    function turn(dx: number, dy: number) {
      yaw -= dx * 0.0036;
      if (actor) elevation = clamp(elevation + dy * 0.0036, -0.17, 1.12);
      else pitch = clamp(pitch - dy * 0.0036, -1.32, 1.32);
      dirty = true;
    }
    function move(x: number, z: number) {
      if (!blocked(room.walls, player.x + x, player.z)) player.x += x;
      if (!blocked(room.walls, player.x, player.z + z)) player.z += z;
    }
    function movePlayer(dt: number, fast: boolean) {
      const down = (k: string) => Number(keys.has(k));
      const h = down("KeyD") - down("KeyA") + stick.current.x;
      const v = down("KeyS") - down("KeyW") + stick.current.y;
      if (!h && !v) return 0;
      leaveSeat();
      if (gesture) act("");
      const speed = speeds[actor?.kind ?? "first"][fast ? 1 : 0];
      const travel = (dt * speed) / Math.max(1, Math.hypot(h, v));
      const dx = (Math.cos(yaw) * h + Math.sin(yaw) * v) * travel;
      const dz = (Math.cos(yaw) * v - Math.sin(yaw) * h) * travel;
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.065));
      const ox = player.x,
        oz = player.z;
      for (let i = 0; i < steps; i++) move(dx / steps, dz / steps);
      const { x, z } = player;
      const moved = Math.hypot(x - ox, z - oz);
      if (moved > 0) {
        facing += wrap(Math.atan2(x - ox, z - oz) - facing) * (1 - Math.exp(-19 * dt));
        setActive(
          z > 5
            ? 0
            : x < 5
              ? x < -1.5 && z < -3
                ? 2
                : 1
              : x > 9.25
                ? 5
                : z > 2.55 && x > 6.3 && x < 9
                  ? 4
                  : 3,
        );
        dirty = true;
      }
      return moved / Math.max(0.001, dt);
    }
    function reachable(at: Seat) {
      const { x, z } = at.position;
      if (Math.hypot(x - player.x, z - player.z) > 1.47) return false;
      for (let j = 1; j < 10; j++)
        if (
          blocked(
            room.cameraWalls,
            player.x + ((x - player.x) * j) / 10,
            player.z + ((z - player.z) * j) / 10,
          )
        )
          return false;
      return true;
    }
    function updateSeats() {
      let best = sitting,
        bestScore = Infinity;
      if (actor && !sitting) {
        for (const at of room.seats) {
          if (!reachable(at)) continue;
          const x = at.position.x - player.x,
            z = at.position.z - player.z;
          const score = Math.hypot(x, z) + 0.35 * (Math.sin(yaw) * x + Math.cos(yaw) * z);
          if (score < bestScore) {
            bestScore = score;
            best = at;
          }
        }
      }
      if (best !== candidate) {
        candidate = best;
        setSeat(best?.kind ?? "");
      }
    }
    function orbit() {
      if (!actor) {
        cam.position.set(player.x, 1.55, player.z);
        cam.rotation.set(pitch, yaw, 0, "YXZ");
        return;
      }
      const p = sitting?.position ?? player;
      const h = actor.height;
      target.set(
        p.x,
        sitting ? sitting.position.y + (actor.kind === "chibi" ? 0.29 : 0.25) : h * 0.53,
        p.z,
      );
      const dx = Math.sin(yaw),
        dz = Math.cos(yaw);
      // Keep the sofa shot in the aisle in front of the meeting table.
      const radius = Math.min(
        h * distance * Math.max(1, 0.53 / cam.aspect),
        sitting?.kind === "沙发" ? 1.88 : Infinity,
      );
      let length = radius * Math.cos(elevation);
      // Sweep from the avatar, shortening the camera arm before a wall or door.
      for (let step = 0.08; step < length; step += 0.06) {
        if (blocked(room.cameraWalls, p.x + dx * step, p.z + dz * step)) {
          length = Math.max(0.1, step - 0.065);
          break;
        }
      }
      const rise = Math.max(
        radius * Math.sin(elevation),
        Math.sqrt(Math.max(0, Math.min(radius, h * 1.22) ** 2 - length ** 2)),
      );
      cam.position.set(p.x + dx * length, clamp(target.y + rise, 0.26, 2.99), p.z + dz * length);
      cam.lookAt(target);
    }
    function tick(now: number) {
      const dt = Math.min(0.125, (now - last) / 1000);
      last = now;
      if (!dialog.open) {
        const fast = keys.has("ShiftLeft") || keys.has("ShiftRight");
        const speed = movePlayer(dt, fast);
        if (actor || !speed) stepProgress = 0;
        if (actor) {
          if (gesture && (remaining -= dt) <= 0) act("");
          if (speed || sitting || gesture) rest = 0;
          else if ((rest += dt) > 14 && actor.kind === "chibi") {
            gesture = Math.random() < 0.5 ? "Sleep" : "Portrait";
            remaining = actor.duration(gesture);
            rest = 0;
          }
          const p = sitting?.position ?? player;
          actor.group.position.set(p.x, 0, p.z);
          actor.group.rotation.y = facing;
          const contact = actor.update(dt, gesture, speed, sitting?.position.y ?? 0, fast);
          if (contact) footsteps.play(actor.kind, speed, stepVolume.current);
          dirty = true;
        } else if (speed) {
          // First person has no animation clock. Only count actual travel after collisions.
          stepProgress += (speed * dt) / (fast ? 1.02 : 0.81);
          if (stepProgress >= 1) {
            stepProgress -= 1;
            footsteps.play("first", speed, stepVolume.current);
          }
        }
        if (dirty) {
          orbit();
          cam.updateMatrixWorld();
          updateSeats();
          ray.setFromCamera(new T.Vector2(), cam);
          ray.far = actor ? 6 : 3.7;
          const hit = player.x > 5 ? ray.intersectObjects(room.targets, false)[0] : undefined;
          const id = hit && hit.point.distanceTo(player) < 4.2 ? hit.object.userData.id : 0;
          if (id !== near) {
            near = id;
            setFocus(near);
          }
          if (cpu) {
            cpu.setSize(el.clientWidth, el.clientHeight);
            cpu.render(cam);
            refineAt = now + 220;
          }
          renderer?.render(scene, cam);
          dirty = false;
        } else if (cpu && now > refineAt) {
          cpu.setSize(el.clientWidth, el.clientHeight, true);
          cpu.render(cam);
          refineAt = Infinity;
        }
      }
      frame = requestAnimationFrame(tick);
    }
    function inspect(id: number) {
      if (!id || dialog.open) return;
      if (document.pointerLockElement === el) document.exitPointerLock();
      clearInput();
      setDetail(id);
      dialog.showModal();
    }
    function key(e: KeyboardEvent) {
      if (dialog.open || e.altKey || e.ctrlKey || e.metaKey) return;
      keys.add(e.code);
      if (e.repeat) return;
      if (e.code === "KeyE") {
        if (sitting || !near) sit();
        else inspect(near);
      }
      if (e.code === "KeyR") jump(0);
      if (e.code === "KeyF") toggleFull();
      if (e.code === "KeyV") void select(actor ? "first" : lastKind);
      if (e.code === "KeyC") face();
      if (e.code === "Escape") setMenu(false);
      if (actor && e.code.startsWith("Digit")) {
        const name = Object.keys(gestures[actor.kind])[Number(e.key) - 1];
        if (name) act(name);
      }
    }
    function up(e: KeyboardEvent) {
      keys.delete(e.code);
    }
    let drag = -1,
      x = 0,
      y = 0,
      travel = 0;
    function start(e: PointerEvent) {
      if (drag >= 0) return;
      el.setPointerCapture(e.pointerId);
      drag = e.pointerId;
      x = e.clientX;
      y = e.clientY;
      travel = 0;
    }
    function pan(e: PointerEvent) {
      if (document.pointerLockElement === el) return;
      if (drag !== e.pointerId) return;
      turn(e.clientX - x, e.clientY - y);
      travel += Math.abs(e.clientX - x) + Math.abs(e.clientY - y);
      x = e.clientX;
      y = e.clientY;
    }
    function end(e: PointerEvent) {
      if (drag !== e.pointerId) return;
      drag = -1;
      if (travel > 5) return;
      if (document.pointerLockElement === el) {
        if (near) inspect(near);
        else sit();
        return;
      }
      ray.setFromCamera(
        new T.Vector2((e.clientX / el.clientWidth) * 2 - 1, 1 - (e.clientY / el.clientHeight) * 2),
        cam,
      );
      ray.far = actor ? 6 : 3.7;
      const hit = ray.intersectObjects(room.targets, false)[0];
      let clicked: Seat | undefined;
      if (actor && !sitting) {
        // A direct tap on the avatar plays a greeting without locking the pointer.
        const center = actor.group.position.clone().add(new T.Vector3(0, actor.height * 0.55, 0));
        const torso = new T.Box3().setFromCenterAndSize(
          center,
          new T.Vector3(0.38, actor.height * 0.85, 0.38),
        );
        if (ray.ray.intersectsBox(torso)) {
          const reactions = ["Wave", "Proud", "Heart", "Joy"];
          act(actor.kind === "chibi" ? reactions[petIndex++ % reactions.length] : "Curtsey");
          return;
        }
        const point = new T.Vector3();
        let min = Infinity;
        for (const at of room.seats) {
          if (!reachable(at) || !ray.ray.intersectBox(at.bounds, point)) continue;
          const d = point.distanceTo(cam.position);
          if (d < min) {
            clicked = at;
            min = d;
          }
        }
      }
      if (hit && player.x > 5 && hit.point.distanceTo(player) < 4.2)
        inspect(hit.object.userData.id);
      else if (clicked) sit(clicked);
      else if (e.pointerType === "mouse") el.requestPointerLock?.()?.catch(() => {});
    }
    function mouse(e: MouseEvent) {
      if (document.pointerLockElement === el) turn(e.movementX, e.movementY);
    }
    function reset() {
      clearInput();
      drag = -1;
      setLocked(document.pointerLockElement === el);
    }
    function zoom(e: WheelEvent) {
      if (actor) distance = clamp(distance + e.deltaY * 0.0013, 0.82, 2.6);
      else cam.fov = clamp(cam.fov + e.deltaY * 0.04, 30, 80);
      cam.updateProjectionMatrix();
      dirty = true;
    }

    window.addEventListener("resize", resize, options);
    window.addEventListener("keydown", footsteps.unlock, options);
    window.addEventListener("pointerdown", footsteps.unlock, options);
    window.addEventListener("pointerup", footsteps.unlock, options);
    window.addEventListener("keydown", key, options);
    window.addEventListener("keyup", up, options);
    window.addEventListener("blur", reset, options);
    document.addEventListener("pointerlockchange", reset, options);
    document.addEventListener("mousemove", mouse, options);
    el.addEventListener("webglcontextlost", () => setSoftware(true), options);
    el.addEventListener("pointerdown", start, options);
    el.addEventListener("pointermove", pan, options);
    el.addEventListener("pointerup", end, options);
    el.addEventListener("pointercancel", reset, options);
    el.addEventListener("wheel", zoom, options);
    resize();
    controls.current = { jump, select, act, sit, face, inspect };
    jump(1);
    if (!software) void select("chibi");
    else {
      setView("first");
      setSeat("");
      setSeated(false);
      setMenu(false);
      setNotice("兼容模式 · 角色展示需要 WebGL 2");
    }
    frame = requestAnimationFrame(tick);
    return () => {
      alive = false;
      cancelPrefetch?.();
      controller.abort();
      footsteps.dispose();
      controls.current = null;
      disposeAvatars();
      cancelAnimationFrame(frame);
      room.dispose();
      renderer?.dispose();
    };
  }, [software]);
  function toggleFull() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void canvas.current?.parentElement?.requestFullscreen?.().catch(() => {});
  }
  function joystick(e: React.PointerEvent<HTMLDivElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = e.currentTarget.getBoundingClientRect(),
      x = e.clientX - r.left - r.width / 2,
      y = e.clientY - r.top - r.height / 2,
      l = Math.max(32, Math.hypot(x, y));
    stick.current = { x: x / l, y: y / l };
    e.currentTarget.style.setProperty(
      "--offset",
      "translate(" + (x / l) * 30 + "px," + (y / l) * 30 + "px)",
    );
  }
  const photo = detail < 0 ? photos[active] : exhibitPhotos[detail];
  const caption =
    detail < 0
      ? active < 2
        ? "305 工位区"
        : active <= 2
          ? "窗边工位"
          : active === 5
            ? "307 荣誉柜"
            : "307 会议室"
      : exhibits[detail];
  return (
    <section className="tour">
      <canvas key={software ? "cpu" : "gl"} ref={canvas} aria-label="基地三维漫游" />
      <header>
        <Link href="/">←　返回首页</Link>
        <span>
          基地环境 {software && "· 兼容模式"} <i /> 花江慧谷 4 号楼
        </span>
        <div className="flex gap-5">
          <button onClick={() => controls.current?.inspect(-1)}>现场照片</button>
          <button onClick={toggleFull}>⛶　全屏</button>
        </div>
      </header>
      <SoundPlayer stepVolume={stepVolume} />
      {!software && (
        <div className="views" role="group" aria-label="漫游视角">
          {views.map(([key, label]) => (
            <button
              key={key}
              aria-pressed={key === view}
              onClick={() => controls.current?.select(key)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {notice && (
        <div role="status" className="notice">
          {notice}
        </div>
      )}
      {(view === "first" || focus > 0) && <div className="aim" />}
      <div className="actions">
        {view !== "first" && !software && (
          <>
            {menu && !seated && (
              <div className="pose-list" role="group" aria-label="白龙娘动作">
                {Object.entries(gestures[view]).map(([name, label], i) => (
                  <button
                    key={name}
                    aria-pressed={action === name}
                    onClick={() => controls.current?.act(name)}
                  >
                    <kbd>{i + 1}</kbd>
                    {label}
                  </button>
                ))}
              </div>
            )}
            {seat && (
              <button className="sit" onClick={() => controls.current?.sit()}>
                {(seated || !focus) && <kbd>E</kbd>}
                {seated ? "起身" : "坐下 · " + seat}
              </button>
            )}
            <button onClick={() => controls.current?.face()}>
              <kbd>C</kbd>看正面
            </button>
            {!seated && (
              <button aria-expanded={menu} onClick={() => setMenu(!menu)}>
                {menu
                  ? "收起动作"
                  : action
                    ? Object.entries(gestures[view]).find(([key]) => key === action)?.[1]
                    : "角色动作"}{" "}
                {menu ? "⌄" : "⌃"}
              </button>
            )}
          </>
        )}
      </div>
      {focus > 0 && (
        <button className="hint" onClick={() => controls.current?.inspect(focus)}>
          {!seated && "E　"}
          {focus === 253 ? "查看板书" : "查看奖项"}
        </button>
      )}
      <div
        className="stick"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          joystick(e);
        }}
        onPointerMove={joystick}
        onLostPointerCapture={(e) => {
          stick.current = { x: 0, y: 0 };
          e.currentTarget.style.removeProperty("--offset");
        }}
      >
        <div />
      </div>
      <div className="dock">
        <nav>
          {stops.map((s, i) => (
            <button key={s} aria-pressed={active === i} onClick={() => controls.current?.jump(i)}>
              {s}
            </button>
          ))}
        </nav>
        <p>
          {locked ? "移动鼠标环视　·　Esc 释放鼠标" : "拖动环视　·　单击锁定视角"}　·　WASD
          移动　·　Shift 加速　·　滚轮缩放　·　V 切换视角　·　E 互动
        </p>
        <small>摇杆移动　·　滑动环视　·　轻触座椅或奖牌</small>
      </div>
      <dialog
        ref={modal}
        onClick={(e) => {
          if (e.target === modal.current) modal.current.close();
        }}
      >
        {detail !== 0 && (
          <article>
            <button onClick={() => modal.current?.close()} aria-label="关闭">
              ×
            </button>
            <h2>{caption}</h2>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={"/environment/" + (photo ?? detail) + ".jpg"} alt={caption} />
            <footer>
              {photo
                ? "基地实拍"
                : `现场视频截帧　·　${Math.floor(detail / 60)} 分 ${detail % 60} 秒`}
              　　
              <Link href="/honors/">历史荣誉 ↗</Link>
            </footer>
          </article>
        )}
      </dialog>
    </section>
  );
}
