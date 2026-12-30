import { allLayers, allViews, icon, template, type Layer, type View } from "./panel";
import { createScene, lens, registration } from "./scene";

const ONLINE = "/dragon-v2/";
const seconds = 1.2;
export function mount(host: HTMLElement, local: Record<string, string> = {}) {
  const path = (file: string) => local[file] || ONLINE + file;
  const app = new AbortController();
  const { signal } = app;
  let session = new AbortController();
  let scene: Awaited<ReturnType<typeof createScene>> | undefined;
  let ready = false,
    fallback = false,
    playing = false,
    standing = true,
    comparison = false;
  let view: View = "front",
    custom = false,
    portrait = false,
    frames = 36,
    phase = 0;
  let last = 0,
    raf = 0,
    overlay = false,
    loadTimer = 0;
  let manualMode: boolean | undefined;
  const narrow = window.matchMedia("(max-width: 610px) and (orientation: portrait)");
  const hidden = new Set<Layer | "sky">();
  const cache = new Map<string, HTMLImageElement>();
  const decoded = new WeakSet<HTMLImageElement>();
  const pendingDecode = new WeakMap<HTMLImageElement, Promise<boolean>>();
  let requested: HTMLImageElement | undefined,
    backupLabel = "";
  host.innerHTML = template();
  const el = <E extends HTMLElement = HTMLElement>(selector: string) =>
    host.querySelector<E>(selector)!;
  const btn = (op: string) => el<HTMLButtonElement>(`[data-op="${op}"]`);
  const pressed = (node: HTMLElement, yes: boolean) =>
    node.setAttribute("aria-pressed", String(yes));
  const progress = el<HTMLInputElement>(".sl-progress input");
  const match = el(".sl-match");
  const alpha = el<HTMLInputElement>(".sl-match input");
  const layersLabel = el(".sl-comparison");
  const controls = el(".sl-controls");
  const setEnabled = (on: boolean) => {
    for (const element of [controls, el(".sl-tools"), el(".sl-views"), match]) {
      element.toggleAttribute("inert", !on);
    }
  };
  const speed = el<HTMLSelectElement>("select");
  const live = el(".sl-live");
  const still = el(".sl-renders");
  const notice = el(".sl-alert");
  const ref = el(".sl-reference");
  const sheet = el<HTMLImageElement>(".sl-reference img");
  const panel = el(".sl-layers");
  const load = el(".sl-loading");
  const play = btn("play");
  const shot = () => lens(view, portrait);
  function mixReference() {
    host.style.setProperty("--ref-opacity", String(Number(alpha.value) / 100));
    alpha.setAttribute("aria-valuetext", alpha.value + "%");
    el(".sl-match output").textContent = alpha.value + "%";
  }
  function matchMode() {
    overlay = comparison && (manualMode ?? narrow.matches);
    host.classList.toggle("sl-overlay", overlay);
    match.hidden = !comparison;
    el(".sl-match label").hidden = !overlay;
    layersLabel.hidden = !comparison || overlay;
    pressed(btn("split"), !overlay);
    pressed(btn("overlay"), overlay);
    mixReference();
  }
  btn("fullscreen").hidden = !document.fullscreenEnabled;
  function layers(open: boolean) {
    panel.hidden = !open;
    btn("layers").setAttribute("aria-expanded", String(open));
  }
  function applyLayers() {
    for (const key of [...allLayers, "sky"] as const) {
      const button = el<HTMLButtonElement>(`[data-layer="${key}"]`);
      const forced = comparison && (key === "Sprite" || key === "sky");
      const on = !forced && !hidden.has(key);
      button.disabled = forced;
      button.hidden = key !== "sky" && !!scene && !scene.hasGroup(key);
      pressed(button, on);
      button.querySelector("span")!.innerHTML = icon(on ? "visible" : "hidden");
      if (key !== "sky") scene?.visible(key, on);
    }
    host.classList.toggle("sl-clean", comparison || hidden.has("sky"));
    host.classList.toggle("sl-compare", comparison);
    btn("layers").hidden = fallback;
    ref.hidden = !comparison;
    matchMode();
    el(".sl-comparison span").textContent = fallback ? "备用渲染" : "三维模型";
    pressed(btn("compare"), comparison);
  }
  function markView() {
    for (const key of allViews) {
      const control = el<HTMLButtonElement>(`[data-view="${key}"]`);
      pressed(control, !custom && key === view);
      control.hidden = false;
      const faceShot =
        (key === "angle" && (portrait || comparison)) || (key === "side" && portrait);
      control.title = faceShot ? "面部转面" : "";
      if (key === "side") control.querySelector("span")!.textContent = faceShot ? "侧脸" : "左侧";
      if (key === "angle") control.querySelector("span")!.textContent = faceShot ? "斜脸" : "斜侧";
    }
  }
  function fit() {
    const w = live.clientWidth,
      h = live.clientHeight;
    if (!w || !h) return;
    scene?.resize(shot(), !custom);
    if (fallback) fitStill();
    if (comparison) {
      const { v, imageScale: s, portrait: face, crop, trimLeft } = registration(shot(), w, h);
      const source = path(face ? "portrait.png" : "turnaround.png");
      if (sheet.getAttribute("src") !== source) sheet.src = source;
      const mask = sheet.parentElement!;
      mask.style.clipPath = trimLeft ? `inset(0 0 0 ${trimLeft * s}px)` : "";
      mask.style.width = crop * s + "px";
      mask.style.height = 887 * s + "px";
      sheet.style.width = 1774 * s + "px";
      sheet.style.left = (crop / 2 - v.cx) * s + "px";
      sheet.style.top = (443.5 - v.cy) * s + "px";
      if (view === "shoes") {
        mask.style.height = h + "px";
        sheet.style.top = h / 2 - v.cy * s + "px";
      }
    }
  }
  function fitStill() {
    const w = live.clientWidth,
      h = live.clientHeight;
    if (!w || !h) return;
    const lensKey = standing ? shot() : "front";
    const { pixels } = registration(lensKey, w, h);
    const face = ["face", "faceAngle", "profile"].includes(lensKey);
    // The orthographic camera heights match studio.py. Scale against the
    // reference instead of fitting opaque margins independently.
    const pixelHeight = !standing ? 898 : face ? 193 : lensKey === "shoes" ? 170 : 898;
    const height = pixels * pixelHeight;
    still.style.setProperty("--still-height", height + "px");
    still.style.setProperty("--still-offset", lensKey === "shoes" ? 12 * pixels + "px" : "0px");
    const floor = el(".sl-floor");
    floor.hidden = face || lensKey === "shoes";
    floor.style.width = 748 * pixels + "px";
    floor.style.left = "50%";
    floor.style.top = 50 + ((431 * pixels) / h) * 100 + "%";
  }
  function stillImage(file: string) {
    let image = cache.get(file);
    if (!image) {
      image = new Image();
      image.dataset.render = file;
      image.alt = "白龙娘 V2 · Blender 备用渲染";
      image.decoding = "async";
      image.fetchPriority = file === "front.webp" ? "high" : "auto";
      image.src = path(file);
      cache.set(file, image);
    }
    return image;
  }
  function prepare(image: HTMLImageElement) {
    let task = pendingDecode.get(image);
    if (!task) {
      task = image
        .decode()
        .then(() => {
          if (!image.naturalWidth) return false;
          decoded.add(image);
          return true;
        })
        .catch(() => false);
      pendingDecode.set(image, task);
    }
    return task;
  }
  function showStill(file: string) {
    const image = stillImage(file);
    if (requested === image) return;
    requested = image;
    const present = (ok: boolean) => {
      if (signal.aborted || !fallback || requested !== image) return;
      if (ok) {
        if (still.firstChild !== image) still.replaceChildren(image);
        el(".sl-alert span").textContent = backupLabel;
      } else {
        el(".sl-alert span").textContent = still.firstChild
          ? "备用图缺失 · 保留上一张"
          : "备用渲染载入失败";
        cache.delete(file);
      }
    };
    if (decoded.has(image)) present(true);
    else void prepare(image).then(present);
  }
  const frame = () => Math.floor(phase * frames + 1e-6) % frames;
  function draw() {
    if (!ready) return;
    if (fallback) {
      const file = standing
        ? (shot() === "faceAngle" ? "face3" : shot()) + ".webp"
        : "walk" + frame() + ".webp";
      showStill(file);
    } else scene?.pose(standing ? null : phase);
    const i = frame();
    if (
      playing &&
      progress.value === String(i) &&
      progress.max === String(frames - 1) &&
      el(".sl-progress output").textContent?.startsWith(String(i + 1).padStart(2, "0"))
    )
      return;
    progress.max = String(frames - 1);
    progress.value = String(i);
    progress.style.setProperty("--at", String((i / (frames - 1)) * 100) + "%");
    el(".sl-progress output").textContent =
      (standing ? "—" : String(i + 1).padStart(2, "0")) + " / " + frames;
    progress.setAttribute(
      "aria-valuetext",
      standing ? "站姿" : "第 " + (i + 1) + " 帧，共 " + frames + " 帧",
    );
  }
  function tick(now: number) {
    if (!playing || signal.aborted) return;
    const elapsed = last ? Math.max(0, now - last) / 1000 : 0;
    phase = (phase + (elapsed * Number(speed.value)) / (scene?.duration ?? seconds)) % 1;
    last = now;
    draw();
    raf = requestAnimationFrame(tick);
  }
  function motion(pose: boolean, run: boolean, at = phase) {
    standing = pose;
    playing = run;
    phase = at;
    last = 0;
    scene?.playback(run);
    if (fallback) {
      if (!standing) {
        for (let i = 0; i < 8; i++) void prepare(stillImage("walk" + i + ".webp"));
        view = "front";
        portrait = false;
        // The eight archived oblique renders have no matched reference.
        if (comparison) {
          comparison = false;
          applyLayers();
        }
        markView();
      }
      fit();
    }
    pressed(btn("pose"), standing);
    pressed(btn("walk"), !standing);
    play.innerHTML = icon(playing ? "pause" : "play");
    play.setAttribute("aria-label", playing ? "暂停" : "播放");
    cancelAnimationFrame(raf);
    draw();
    if (run) raf = requestAnimationFrame(tick);
  }
  function choose(v: View) {
    if (fallback && !standing) motion(true, false, 0);
    portrait =
      v === "face" || (v === "angle" && (comparison || portrait)) || (v === "side" && portrait);
    view = v;
    custom = false;
    markView();
    fit();
    if (fallback) draw();
  }
  function compare(enabled: boolean) {
    comparison = enabled;
    custom = false;
    if (enabled) {
      motion(true, false, 0);
      if (view === "angle" && !portrait) view = "front";
    }
    applyLayers();
    choose(view);
  }
  function reset() {
    motion(true, false, 0);
    speed.value = "1";
    manualMode = undefined;
    alpha.value = "45";
    hidden.clear();
    view = "front";
    compare(false);
  }
  function backup(why: string) {
    if (signal.aborted || fallback) return;
    clearTimeout(loadTimer);
    const owner = session;
    owner.abort();
    scene = undefined;
    fallback = true;
    ready = false;
    frames = 8;
    playing = false;
    cancelAnimationFrame(raf);
    backupLabel = why + " · 备用渲染";
    setEnabled(false);
    layers(false);
    load.hidden = false;
    el(".sl-loading span").textContent = "正在载入备用渲染";
    el(".sl-tips").hidden = true;
    host.classList.remove("sl-detail");
    host.dataset.mode = "loading";
    // Decoding must finish before signaling readiness. A cached HTTP response
    // alone cannot guarantee that an image will be painted on the next frame.
    const first = stillImage("front.webp");
    const complete = (ok: boolean) => {
      if (signal.aborted || owner !== session || !fallback || ready) return;
      clearTimeout(loadTimer);
      ready = true;
      still.hidden = false;
      notice.hidden = false;
      load.hidden = true;
      host.dataset.mode = "fallback";
      el(".sl-alert span").textContent = ok ? backupLabel : "备用渲染载入失败";
      setEnabled(true);
      reset();
      if (ok) {
        for (let i = 0; i < 8; i++) void prepare(stillImage("walk" + i + ".webp"));
      }
    };
    loadTimer = window.setTimeout(() => complete(false), 15000);
    void prepare(first).then(complete);
  }
  async function bytes(token: AbortSignal) {
    const file = "dragon-v2.glb";
    if (local[file]) {
      const binary = atob(local[file]);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return bytes.buffer;
    }
    const res = await fetch(path(file), { signal: token, cache: "no-cache" });
    if (!res.ok) throw new Error("GLB");
    return await res.arrayBuffer();
  }
  async function start() {
    session.abort();
    session = new AbortController();
    const token = session.signal;
    host.dataset.mode = "loading";
    ready = false;
    fallback = false;
    requested = undefined;
    cache.clear();
    still.replaceChildren();
    scene = undefined;
    motion(true, false, 0);
    layers(false);
    comparison = false;
    portrait = false;
    custom = false;
    view = "front";
    hidden.clear();
    applyLayers();
    markView();
    frames = 36;
    still.hidden = true;
    notice.hidden = true;
    el(".sl-loading span").textContent = "正在载入模型";
    load.hidden = false;
    el(".sl-tips").hidden = false;
    setEnabled(false);
    clearTimeout(loadTimer);
    loadTimer = window.setTimeout(() => {
      if (!token.aborted && !ready) backup("模型加载超时");
    }, 45000);
    try {
      const result = await createScene(
        live,
        () => bytes(token),
        token,
        () => {
          custom = true;
          markView();
        },
        backup,
      );
      if (token.aborted) {
        result.dispose();
        return;
      }
      clearTimeout(loadTimer);
      scene = result;
      ready = true;
      cache.clear();
      still.replaceChildren();
      applyLayers();
      markView();
      fit();
      draw();
      load.hidden = true;
      setEnabled(true);
      host.dataset.mode = "webgl";
    } catch (error) {
      if (token.aborted) return;
      backup(
        error instanceof Error && error.message.includes("WebGL") ? "WebGL 不可用" : "模型加载失败",
      );
    }
  }
  function step(delta: number) {
    const next = standing ? (delta > 0 ? 0 : frames - 1) : (frame() + frames + delta) % frames;
    motion(false, false, next / frames);
  }
  function act(op: string) {
    if (op !== "layers") layers(false);
    switch (op) {
      case "compare":
        compare(!comparison);
        break;
      case "split":
      case "overlay":
        if (comparison) {
          manualMode = op === "overlay";
          custom = false;
          matchMode();
          fit();
          markView();
        }
        break;
      case "layers":
        layers(panel.hidden);
        break;
      case "reset":
        reset();
        break;
      case "fullscreen":
        if (document.fullscreenElement) void document.exitFullscreen();
        else
          void host.requestFullscreen().catch(() => {
            btn("fullscreen").hidden = true;
          });
        break;
      case "retry":
        void start();
        break;
      case "pose":
        motion(true, false, 0);
        break;
      case "walk":
        motion(false, true);
        break;
      case "play":
        motion(false, !playing);
        break;
      case "next":
        step(1);
        break;
      case "prev":
        step(-1);
        break;
    }
  }
  host.addEventListener(
    "click",
    (event) => {
      const button = (event.target as Element).closest("button");
      if (!button) return;
      const { op, view: v, layer } = button.dataset;
      if (op) act(op);
      if (v) {
        layers(false);
        choose(v as View);
      }
      if (layer) {
        const key = layer as Layer | "sky";
        if (hidden.has(key)) hidden.delete(key);
        else hidden.add(key);
        applyLayers();
        scene?.render();
      }
    },
    { signal },
  );
  host.addEventListener(
    "pointerdown",
    (event) => {
      const target = event.target as Node;
      if (!panel.hidden && !panel.contains(target) && !btn("layers").contains(target))
        layers(false);
    },
    { signal },
  );
  // OrbitControls consumes multi-touch via pointer events. Keep the browser
  // from treating its end as a fling that swallows the next control tap.
  live.addEventListener(
    "touchstart",
    (event) => {
      if (event.touches.length > 1 && event.cancelable) event.preventDefault();
    },
    { passive: false, signal },
  );
  live.addEventListener(
    "dblclick",
    () => {
      if (ready) reset();
    },
    { signal },
  );
  alpha.addEventListener("input", mixReference, { signal });
  narrow.addEventListener(
    "change",
    () => {
      if (comparison) {
        matchMode();
        fit();
      }
    },
    { signal },
  );
  progress.addEventListener("input", () => motion(false, false, Number(progress.value) / frames), {
    signal,
  });
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape" && !panel.hidden) {
        layers(false);
        btn("layers").focus();
        return;
      }
      if (event.code === "Space" && (event.target as Element)?.closest("button")) return;
      if (
        !ready ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        (event.target as Element).matches("select,input")
      )
        return;
      const op = (
        { ArrowLeft: "prev", ArrowRight: "next", Space: "play", KeyR: "reset" } as Record<
          string,
          string
        >
      )[event.code];
      if (op) {
        event.preventDefault();
        act(op);
      }
    },
    { signal },
  );
  document.addEventListener(
    "fullscreenchange",
    () => {
      btn("fullscreen").innerHTML = icon(document.fullscreenElement ? "contract" : "expand");
      btn("fullscreen").setAttribute(
        "aria-label",
        document.fullscreenElement ? "退出全屏" : "全屏",
      );
    },
    { signal },
  );
  document.addEventListener(
    "visibilitychange",
    () => {
      last = 0;
    },
    { signal },
  );
  const observer = new ResizeObserver(fit);
  observer.observe(live);
  // React strict mode can mount and unmount synchronously in local development.
  queueMicrotask(() => {
    if (!signal.aborted) void start();
  });
  return () => {
    clearTimeout(loadTimer);
    app.abort();
    session.abort();
    observer.disconnect();
    cancelAnimationFrame(raf);
    requested = undefined;
    cache.clear();
    host.replaceChildren();
  };
}
