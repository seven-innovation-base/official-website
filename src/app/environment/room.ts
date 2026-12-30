import { clusters, worktop, chairOffset } from "./stations";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export type Seat = {
  kind: "工位椅" | "会议椅" | "沙发";
  position: T.Vector3;
  yaw: number;
  bounds: T.Box3;
};

export const exhibitPhotos: Record<number, string> = {
  301: "shelves",
  302: "plaques",
  303: "trophy",
};
export const exhibits: Record<number, string> = {
  301: "307 会议室 · 荣誉柜全景",
  302: "全国大学生市场调查与分析大赛 · 获奖墙",
  303: "2022 年全国大学生数学建模竞赛 · 知网研学奖",
  142: "广西赛区优秀组织学校",
  146: "2024 年全国大学生数学建模竞赛 · 广西赛区优秀组织学校",
  157: "第十二届全国大学生市场调查与分析大赛 · 最佳院校组织奖",
  176: "第十五届全国大学生市场调查与分析大赛 · 二等奖",
  152: "第十五届全国大学生市场调查与分析大赛 · 最佳院校组织奖",
  172: "第十二届全国大学生市场调查与分析大赛 · 一等奖",
  182: "第十五届全国大学生市场调查与分析大赛 · 一等奖",
  216: "2016 美国大学生数学建模竞赛 · Honorable Mention",
  253: "会议室 · 手写板书",
};
export function buildRoom(scene: T.Scene, refresh: () => void) {
  const cube = new T.BoxGeometry(),
    soft = new RoundedBoxGeometry(1, 1, 1, 2, 0.095),
    round = new T.CylinderGeometry(0.5, 0.5, 1, 24),
    ball = new T.SphereGeometry(0.5, 24, 14);
  const materials = new Map<string, T.Material>(),
    textures: T.Texture[] = [];
  const batches = new Map<T.BufferGeometry, Map<T.Material, T.Matrix4[]>>();
  const walls: number[][] = [],
    cameraWalls: number[][] = [],
    seats: Seat[] = [],
    targets: T.Mesh[] = [];
  const black = "#252934",
    steel = "#8d9499",
    white = "#f5f4f0",
    tan = "#d7bf98",
    oak = "#633128",
    navy = "#194057";
  function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
    const el = document.createElement("canvas");
    el.width = w;
    el.height = h;
    draw(el.getContext("2d", { willReadFrequently: true })!);
    const t = new T.CanvasTexture(el);
    textures.push(t);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }
  const wood = new T.MeshLambertMaterial({
    map: paint(512, 256, (c) => {
      c.fillStyle = "#ddb98f";
      c.fillRect(0, 0, 512, 256);
      for (let i = 0; i < 1200; i++) {
        c.fillStyle = i % 2 ? "#7137080b" : "#fff8df18";
        c.fillRect(
          Math.random() * 700 - 200,
          Math.random() * 256,
          Math.random() * 340,
          Math.random() * 2,
        );
      }
    }),
  });
  // Bake contact shadows into the floor for the CPU path as well as WebGL.
  const paving = paint(128, 128, (c) => {
    c.scale(0.5, 0.5);
    c.fillStyle = "#dad7d0";
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 8000; i++) {
      c.fillStyle = i % 2 ? "#ffffff0d" : "#5c52500b";
      c.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    c.strokeStyle = "#aba89f";
    c.lineWidth = 2;
    c.strokeRect(0, 0, 256, 256);
  });
  const tile = paint(1800, 1280, (c) => {
    for (let i = 0; i < 20; i++)
      for (let j = 0; j < 15; j++)
        c.drawImage(paving.image as HTMLCanvasElement, i * 90, j * 90, 90, 90);
    c.translate(700, 500);
    c.scale(100, 100);
    const daylight = c.createLinearGradient(0, -5, 0, 5);
    daylight.addColorStop(0, "#fffaffac");
    daylight.addColorStop(0.51, "#fff5e920");
    daylight.addColorStop(1, "#3e2b2311");
    c.fillStyle = daylight;
    c.fillRect(-7, -5, 18, 10);
    function contact(x: number, z: number, rx: number, rz: number, alpha: number) {
      c.save();
      c.translate(x, z);
      c.scale(rx, rz);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, "rgba(48,32,25," + alpha + ")");
      g.addColorStop(1, "rgba(48,32,25,0)");
      c.fillStyle = g;
      c.fillRect(-1, -1, 2, 2);
      c.restore();
    }
    for (const [row, [x, z, a]] of clusters.entries()) {
      contact(x, z, 1.86, 1.86, 0.36);
      for (let i = 0; i < 3; i++) {
        const theta = a + (i * 2 * Math.PI) / 3;
        const distance = chairOffset(row * 3 + i);
        contact(x + Math.sin(theta) * distance, z + Math.cos(theta) * distance, 0.52, 0.49, 0.3);
        contact(
          x + Math.sin(theta + 0.77) * 0.906,
          z + Math.cos(theta + 0.77) * 0.906,
          0.5,
          0.54,
          0.43,
        );
      }
    }
    contact(7.82, -0.78, 1.9, 4.52, 0.42);
    contact(10.76, -0.38, 0.87, 5.4, 0.54);
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++) contact(7.82 + s * 1.096, -2.6 + i * 1.29, 0.52, 0.54, 0.36);
  });
  const shade = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    map: paint(128, 128, (c) => {
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, "#23180680");
      g.addColorStop(0.65, "#23180635");
      g.addColorStop(1, "#23180600");
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 128);
    }),
  });
  const plane = new T.PlaneGeometry();
  type Finish = string | T.Material;
  let parent = new T.Matrix4();
  function at(x: number, y: number, z: number, a: number, draw: () => void) {
    const old = parent;
    parent = old.clone().multiply(new T.Matrix4().makeRotationY(a).setPosition(x, y, z));
    draw();
    parent = old;
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: Finish,
    geo: T.BufferGeometry = cube,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    let mat: T.Material;
    if (typeof color === "string") {
      if (!materials.has(color)) materials.set(color, new T.MeshLambertMaterial({ color }));
      mat = materials.get(color)!;
    } else mat = color;
    const matrix = new T.Matrix4()
      .makeRotationFromEuler(new T.Euler(rx, ry, rz))
      .scale(new T.Vector3(w, h, d))
      .setPosition(x, y, z)
      .premultiply(parent);
    if (!batches.has(geo)) batches.set(geo, new Map());
    const group = batches.get(geo)!;
    if (!group.has(mat)) group.set(mat, []);
    group.get(mat)!.push(matrix);
    return matrix;
  }
  function shadow(x: number, z: number, w: number, d: number, y = 0.007) {
    box(x, y, z, w, d, 1, shade, plane, -Math.PI / 2);
  }
  function block(x: number, z: number, w: number, d: number, tall = false) {
    const p = new T.Vector3(x, 0, z).applyMatrix4(parent),
      a = parent.elements[0],
      b = parent.elements[8];
    walls.push([p.x, p.z, w / 2 + 0.181, d / 2 + 0.181, a, b]);
    if (tall) cameraWalls.push([p.x, p.z, w / 2 + 0.13, d / 2 + 0.13, a, b]);
  }
  function seat(kind: Seat["kind"], x: number, y: number, z: number, width: number) {
    const position = new T.Vector3(x, y, z).applyMatrix4(parent);
    const yaw = Math.atan2(parent.elements[8], parent.elements[0]);
    const bounds = new T.Box3(
      new T.Vector3(x - width / 2, y - 0.14, -0.27),
      new T.Vector3(x + width / 2, 1.03, 0.23),
    ).applyMatrix4(parent);
    seats.push({ kind, position, yaw, bounds });
  }
  function sign(text: string, bg: string, fg: string) {
    return new T.MeshBasicMaterial({
      map: paint(512, 128, (c) => {
        c.fillStyle = bg;
        c.fillRect(0, 0, 512, 128);
        c.fillStyle = fg;
        c.font = "bold 62px Microsoft YaHei";
        c.textAlign = "center";
        c.fillText(text, 256, 86, 450);
      }),
    });
  }
  const loader = new T.TextureLoader();
  const photoMaps = new Map<number, T.Texture>();
  function photoMap(n: number) {
    const cached = photoMaps.get(n);
    if (cached) return cached;
    const t = loader.load("/environment/" + (exhibitPhotos[n] ?? n) + ".jpg", refresh);
    textures.push(t);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    photoMaps.set(n, t);
    return t;
  }
  // Source rectangles are in a 1140 x 760 reference view of the cabinet.
  function exhibit(
    n: number,
    x: number,
    y: number,
    z: number,
    w: number,
    crop?: number[],
    h = w * 0.67,
  ) {
    const frame =
      n === 253 || crop?.[0] === 873
        ? white
        : n === 216 || (crop && crop[0] < 200)
          ? "#c29c4b"
          : oak;
    box(x, y, z, w + 0.042, h + 0.041, 0.045, frame, cube, -0.12);
    const geo = new T.PlaneGeometry();
    if (crop) {
      const [left, top, width, height] = crop;
      const uv = geo.attributes.uv;
      for (let i = 0; i < 4; i++)
        uv.setXY(
          i,
          (left + uv.getX(i) * width) / 1140,
          1 - (top + (1 - uv.getY(i)) * height) / 760,
        );
    }
    const m = new T.Mesh(geo, new T.MeshBasicMaterial({ map: photoMap(n) }));
    m.matrixAutoUpdate = false;
    m.matrix.copy(parent).multiply(
      new T.Matrix4()
        .makeRotationX(-0.12)
        .scale(new T.Vector3(w, h, 1))
        .setPosition(x, y + 0.003, z + 0.024),
    );
    m.userData.id = n;
    targets.push(m);
    scene.add(m);
  }
  function trophy() {
    // Follow the tapered glass edge and the dark plinth in the portrait.
    const shape = new T.Shape();
    const outline = [
      [331, 451],
      [354, 431],
      [410, 445],
      [525, 503],
      [633, 551],
      [745, 577],
      [629, 1490],
      [710, 1490],
      [739, 1666],
      [362, 1666],
      [392, 1490],
      [454, 1490],
    ];
    outline.forEach(([x, y], i) => {
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    });
    shape.closePath();
    const geo = new T.ShapeGeometry(shape);
    const { uv, position } = geo.attributes;
    for (let i = 0; i < position.count; i++)
      uv.setXY(i, position.getX(i) / 1140, 1 - position.getY(i) / 1710);
    geo.scale(0.00034, -0.00034, 1);
    geo.translate(-0.182, 0.5664, 0);
    // The source has a downward Y axis. Restore front winding after reflection.
    const index = geo.index!;
    for (let i = 0; i < index.count; i += 3) {
      const first = index.getX(i);
      index.setX(i, index.getX(i + 1));
      index.setX(i + 1, first);
    }
    geo.userData.custom = true;
    const m = new T.Mesh(geo, new T.MeshBasicMaterial({ map: photoMap(303), side: T.DoubleSide }));
    m.matrixAutoUpdate = false;
    m.matrix.copy(parent).multiply(new T.Matrix4().makeTranslation(2.94, 1.861, 0.308));
    m.userData.id = 303;
    targets.push(m);
    scene.add(m);
    box(2.94, 1.886, 0.259, 0.116, 0.055, 0.089, black, soft);
  }
  // Dimensions in metres, estimated from the walkthrough. Shared doorway at z=3.4.
  const H = 3.55;
  box(2, 0, 1.4, 18, 12.8, 1, new T.MeshLambertMaterial({ map: tile }), plane, -Math.PI / 2);
  const ceiling = new T.MeshLambertMaterial({ color: white });
  box(2, H, 1.4, 18, 0.1, 12.8, ceiling);
  function wall(x: number, z: number, w: number, d: number) {
    box(x, H / 2, z, w, H, d, white);
    block(x, z, w, d, true);
    box(x, 0.055, z, w + 0.025, 0.11, d + 0.025, "#484649");
    shadow(x, z, w * 1.6 + 0.6, d * 1.6 + 0.6);
  }
  wall(-7, 1.4, 0.14, 12.8);
  wall(11, 1.4, 0.14, 12.8);
  wall(2, -5, 18, 0.14);
  wall(2, 7.8, 18, 0.15);
  wall(5, -1.15, 0.15, 7.7);
  wall(5, 4.55, 0.15, 0.9);
  wall(-6.81, 5, 0.38, 0.15);
  wall(2.205, 5, 14.13, 0.15);
  wall(10.73, 5, 0.54, 0.15);
  function portal(w: number, col: string) {
    box(0, 2.97, 0, w, 0.86, 0.15, white);
    for (const s of [-1, 1]) box((s * w) / 2, 1.27, 0, 0.1, 2.54, 0.22, col);
    box(0, 2.51, 0, w + 0.1, 0.1, 0.22, col);
  }
  at(9.865, 0, 5, 0, () => {
    portal(1.19, navy);
    box(0, 2.69, 0.1, 0.45, 0.15, 0.04, sign("307", "#664734", "#ffeac2"));
    box(0.55, 1.22, -0.55, 0.06, 2.44, 1.1, navy);
    block(0.55, -0.55, 0.06, 1.1, true);
  });
  portalAtEntry();
  function portalAtEntry() {
    at(-5.74, 0, 5, 0, () => {
      portal(1.76, navy);
      box(0, 2.69, 0.1, 0.45, 0.15, 0.04, sign("305", "#664734", "#ffeac2"));
      box(1.53, 1.85, 0.1, 1.05, 0.3, 0.04, sign("大学生数学建模基地", "#494740", "#ffffff"));
      box(2.04, 1.85, 0.13, 0.036, 0.3, 0.02, "#ff9146");
      for (const s of [-1, 1])
        at(0.84 * s, 0, -0.41, Math.PI / 2, () => {
          box(0, 1.23, 0, 0.84, 2.46, 0.055, navy);
          for (const side of [-1, 1]) {
            box(0, 1.34, side * 0.038, 0.69, 1.99, 0.028, "#244e62", soft);
            box(0.29, 1.04, side * 0.08, 0.035, 0.15, 0.035, "#c4a779", round, 0, 0, Math.PI / 2);
          }
          block(0, 0, 0.84, 0.06, true);
        });
    });
  }
  at(5, 0, 3.4, -Math.PI / 2, () => {
    portal(1.4, oak);
    box(0.67, 1.22, -0.65, 1.34, 2.44, 0.06, oak, cube, 0, Math.PI / 2);
    block(0.67, -0.65, 0.06, 1.34, true);
  });
  const lamp = new T.MeshBasicMaterial({ color: 0xffffff });
  for (const x of [-5.2, -1.3, 2.8, 6.8, 9.1])
    for (const z of [-2.5, 1.5]) {
      for (const s of [-1, 1]) box(x + s * 0.85, 3.27, z, 0.013, 0.5, 0.013, black);
      box(x, 3.03, z, 2.12, 0.06, 0.095, black);
      box(x, 2.99, z, 2.1, 0.04, 0.09, lamp);
    }
  for (const z of [-3.47, 0.33, 3.68]) {
    box(-1, 3.27, z, 0.047, 11.85, 0.047, "#924738", round, 0, 0, Math.PI / 2);
    for (const x of [-5.8, -2, 1.91, 4.64]) {
      box(x, 3.38, z, 0.019, 0.22, 0.019, steel, round);
      box(x, 3.27, z, 0.069, 0.042, 0.069, "#683e39", round, 0, 0, Math.PI / 2);
    }
  }
  box(1.9, 3.205, 0, 0.058, 9.93, 0.058, "#924738", round, Math.PI / 2);
  for (const z of [-3.86, 1.04]) box(-1, 3.42, z, 12, 0.235, 0.4, white);
  const glass = new T.MeshBasicMaterial({
    map: paint(512, 512, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0, "#d3e9ff");
      g.addColorStop(0.58, "#fffefa");
      g.addColorStop(1, "#d1e2e6");
      c.fillStyle = g;
      c.fillRect(0, 0, 512, 512);
      c.fillStyle = "#edf1ed";
      c.fillRect(0, 195, 320, 360);
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 4; j++) {
          c.fillStyle = "#d6e2e7";
          c.fillRect(11 + i * 60, 226 + j * 95, 42, 55);
          c.fillStyle = "#f7fafa";
          c.fillRect(31 + i * 60, 226 + j * 95, 3, 55);
        }
    }),
  });
  for (const x of [-3.92, 1.85, 8])
    at(x, 0, -4.86, 0, () => {
      box(0, 1.96, 0, 4.98, 2.45, 0.05, glass);
      for (const dx of [-2.48, -1.23, 0, 1.23, 2.48])
        box(dx, 1.95, 0.04, 0.055, 2.48, 0.075, black);
      for (const y of [0.76, 1.35, 2.7, 3.16]) box(0, y, 0.065, 5, 0.05, 0.09, black);
      for (let i = -15; i <= 15; i++) box(i * 0.155, 1.04, 0.12, 0.018, 0.58, 0.018, steel, round);
      box(0, 1.33, 0.12, 5, 0.035, 0.035, steel);
      for (const s of [-1, 1])
        for (let i = 0; i < (x === 8 ? 17 : s === 1 ? 10 : 5); i++)
          box(
            s * (2.52 - i * 0.115),
            1.88,
            0.19,
            0.16,
            2.93,
            0.14,
            i % 2 ? "#aaa097" : "#bdb4aa",
            round,
          );
      block(0, 0.1, 5.1, 0.35);
    });
  for (const x of [-2.98, 1.46, 7.13]) {
    box(x, 1.95, 4.9, 3.25, 1.95, 0.04, tan);
    for (let i = 0; i < 43; i++)
      box(x, 1.02 + i * 0.044, 4.85, 3.2, 0.035, 0.055, "#e6dfcd", cube, 0.35);
  }

  const screen = new T.MeshBasicMaterial({
    map: paint(512, 300, (c) => {
      c.fillStyle = "#132132";
      c.fillRect(0, 0, 512, 300);
      c.fillStyle = "#24364a";
      c.fillRect(0, 0, 89, 300);
      for (let i = 0; i < 24; i++) {
        c.fillStyle = ["#70ced5", "#b09ce6", "#ecb785", "#ffffff"][i % 4];
        c.fillRect(110 + (i % 4) * 16, 12 + i * 12, 40 + Math.random() * 220, 4);
        c.fillStyle = "#92a7b8";
        c.fillRect(14, 12 + i * 12, 50, 3);
      }
    }),
  });
  function pc(on: boolean) {
    box(0, 0.8, 0, 0.27, 0.025, 0.18, black, soft);
    box(0, 0.96, 0, 0.055, 0.32, 0.05, black);
    box(0, 1.1, 0.02, 0.59, 0.35, 0.042, black, soft);
    box(0, 1.1, 0.043, 0.565, 0.32, 0.003, on ? screen : "#18212b");
    box(0, 0.801, 0.31, 0.395, 0.025, 0.132, black, soft);
    for (let j = 0; j < 5; j++) box(0, 0.815, 0.265 + j * 0.022, 0.37, 0.002, 0.016, "#485260");
    box(0.3, 0.81, 0.31, 0.064, 0.05, 0.106, black, ball);
  }
  const meshFabric = new T.MeshLambertMaterial({
    map: paint(128, 128, (c) => {
      c.fillStyle = "#aaa9b1";
      c.fillRect(0, 0, 128, 128);
      c.fillStyle = "#48495968";
      for (let i = 0; i < 128; i += 3) {
        c.fillRect(i, 0, 1, 128);
        c.fillRect(0, i, 128, 1);
      }
    }),
  });
  function chair(wooden: boolean) {
    seat(wooden ? "会议椅" : "工位椅", 0, 0.5025, 0.015, 0.48);
    const c = wooden ? oak : black;
    shadow(0, 0, 0.98, 0.93);
    block(0, 0, 0.48, 0.49);
    box(0, 0.46, 0, 0.47, 0.085, 0.46, c, soft);
    for (const s of [-1, 1]) {
      if (wooden) {
        box(0.21 * s, 0.235, 0.18, 0.032, 0.46, 0.032, c);
        box(0.21 * s, 0.52, -0.2, 0.032, 1.03, 0.032, c);
      } else {
        box(0.229 * s, 0.024, -0.018, 0.023, 0.512, 0.023, c, round, Math.PI / 2);
        box(0.229 * s, 0.239, 0.184, 0.023, 0.46, 0.023, c, round, -0.18);
        box(0.229 * s, 0.636, 0, 0.053, 0.034, 0.414, c, soft);
        box(0.229 * s, 0.55, 0.146, 0.022, 0.163, 0.022, c, round);
        box(0.215 * s, 0.729, -0.22, 0.024, 0.578, 0.033, c, soft, -0.142);
      }
    }
    if (wooden) {
      for (const j of [-1, 0, 1]) box(j * 0.086, 0.74, -0.2, 0.04, 0.47, 0.023, c);
      box(0, 0.99, -0.2, 0.48, 0.08, 0.045, c, soft);
    } else {
      box(0, 0.807, -0.232, 0.412, 0.393, 0.023, meshFabric, soft, -0.142);
      box(0, 1.013, -0.259, 0.447, 0.022, 0.032, black, soft);
      box(0, 0.609, -0.205, 0.44, 0.027, 0.036, black, soft);
      box(0, 0.665, -0.249, 0.337, 0.119, 0.032, "#363540", soft, -0.142);
      box(0, 0.021, -0.268, 0.026, 0.465, 0.026, c, round, 0, 0, Math.PI / 2);
    }
  }
  const divider = new T.MeshLambertMaterial({ color: "#d9dfe6", transparent: true, opacity: 0.93 });
  const top = worktop();
  const pink = "#f49fac",
    cream = "#fff3ea",
    teal = "#67afb2";
  const pad = new T.MeshLambertMaterial({
    map: paint(384, 192, (c) => {
      c.fillStyle = "#fff3de";
      c.fillRect(0, 0, 384, 192);
      for (let i = 0; i < 384; i += 22) {
        c.fillStyle = "#ff41564f";
        c.fillRect(i, 0, 11, 192);
        c.fillRect(0, i, 384, 11);
      }
      c.strokeStyle = "#de3553";
      c.lineWidth = 10;
      c.strokeRect(0, 0, 384, 192);
    }),
  });
  const editor = new T.MeshBasicMaterial({
    map: paint(512, 300, (c) => {
      c.fillStyle = "#f2f3fc";
      c.fillRect(0, 0, 512, 300);
      c.fillStyle = "#dbdeee";
      c.fillRect(0, 0, 65, 300);
      c.fillRect(0, 0, 512, 20);
      c.font = "10px monospace";
      for (let k = 0; k < 21; k++) {
        c.fillStyle = ["#5261a0", "#8492b0", "#519182"][k % 3];
        c.fillText(
          [
            "import numpy as np",
            "def predict(x, weights):",
            "    return np.dot(x, weights)",
            "",
            "sample = np.arange(0, 100, 0.1)",
            "result = np.sin(sample)",
            "plt.plot(sample, result)",
          ][k % 7],
          82 + (k % 4) * 15,
          35 + 12 * k,
        );
      }
    }),
  });
  function books(num: number) {
    for (let j = 0; j < num; j++) {
      box(0, 0.801 + j * 0.031, 0, 0.253, 0.028, 0.19, cream, cube, 0, j * 0.08);
      box(
        0,
        0.816 + j * 0.031,
        0,
        0.26,
        0.005,
        0.195,
        [navy, "#b85751", teal, tan][j % 4],
        cube,
        0,
        j * 0.08,
      );
    }
  }
  const keycaps = [black, white].map(
    (color, index) =>
      new T.MeshBasicMaterial({
        map: paint(700, 228, (c) => {
          c.fillStyle = index ? "#c2bec9" : "#181923";
          c.fillRect(0, 0, 700, 228);
          const keys = [
            "1234567890-=",
            "QWERTYUIOP[]",
            "ASDFGHJKL;",
            "ZXCVBNM,./",
            "CTRL ALT     ",
          ];
          keys.forEach((row, k) => {
            for (let j = 0; j < row.length; j++) {
              const x = j * 53 + 8 + k * 7,
                y = 6 + k * 44;
              c.fillStyle = index ? color : "#434655";
              c.fillRect(x, y, 49, 39);
              c.fillStyle = index ? "#777481" : "#ecedfa";
              c.font = "16px Arial";
              c.fillText(row[j], x + 8, y + 21);
            }
          });
        }),
      }),
  );
  function laptop(special: boolean) {
    box(0, 0.798, 0.495, 0.374, 0.015, 0.245, special ? white : steel, soft);
    box(0, 0.808, 0.466, 0.34, 0.005, 0.113, special ? "#d1cbd3" : black);
    box(0, 0.811, 0.466, 0.337, 0.11, 1, keycaps[Number(special)], plane, -Math.PI / 2);
    box(0, 0.807, 0.369, 0.014, 0.291, 0.014, steel, round, 0, 0, Math.PI / 2);
    box(0.248, 0.826, 0.523, 0.009, 0.008, 0.017, steel, soft);
    box(0, 0.807, 0.567, 0.116, 0.002, 0.063, "#ccced7");
    box(0, 0.923, 0.353, 0.375, 0.237, 0.012, special ? white : black, cube, -0.2);
    box(0, 0.924, 0.361, 0.358, 0.209, 0.003, special ? editor : screen, cube, -0.2);
    box(0.248, 0.806, 0.54, 0.062, 0.042, 0.1, special ? pink : white, ball);
  }
  function windowDesk() {
    box(0, 0.788, 0.505, 0.78, 0.004, 0.341, "#578f7b", soft);
    box(0, 0.791, 0.488, 0.63, 0.002, 0.327, pad);
    laptop(true);
    box(0.234, 0.799, 0.226, 0.15, 0.026, 0.063, cream, soft);
    for (let i = 0; i < 3; i++)
      box(0.186 + i * 0.047, 0.817, 0.226, 0.031, 0.018, 0.035, black, soft);
    // Headphones resting on the divider near the window.
    at(-0.32, 0, 0.185, Math.PI / 3, () => {
      for (let k = 0; k < 16; k++) {
        const a = ((k + 0.5) * Math.PI) / 16;
        box(
          0.086 * Math.cos(a),
          1.088 + 0.086 * Math.sin(a),
          0,
          0.02,
          0.014,
          0.032,
          cream,
          soft,
          0,
          0,
          a - Math.PI / 2,
        );
      }
      for (const side of [-1, 1]) {
        box(side * 0.084, 1.064, 0, 0.018, 0.077, 0.03, white);
        box(side * 0.078, 1.016, 0, 0.045, 0.112, 0.092, cream, ball);
        box(side * 0.056, 1.016, 0, 0.02, 0.094, 0.081, "#cebfae", ball);
      }
    });

    at(0.51, 0, 0.565, -0.62, () => {
      box(0, 0.795, 0, 0.23, 0.014, 0.2, black, round);
      box(0, 0.918, 0, 0.042, 0.26, 0.046, black);
      box(0, 1.04, 0.017, 0.494, 0.299, 0.024, black, soft);
      box(0, 1.04, 0.03, 0.479, 0.278, 0.004, editor);
    });
    at(-0.606, 0, 0.59, 0.52, () => {
      books(3);
      for (let i = 0; i < 3; i++) {
        box(-0.12 + 0.072 * i, 0.927, 0.012, 0.052, 0.049, 0.052, [pink, white, teal][i], round);
        box(-0.12 + 0.072 * i, 0.955, 0.012, 0.054, 0.009, 0.054, cream, round);
      }
      box(0.111, 0.94, 0.012, 0.076, 0.078, 0.06, cream, soft);
      box(0.111, 0.944, 0.044, 0.051, 0.041, 0.003, pink);

      for (const s of [-1, 1]) box(s * 0.188, 0.916, 0, 0.013, 0.25, 0.138, cream, soft);
      for (const y of [0.896, 1.03]) box(0, y, 0, 0.378, 0.013, 0.14, cream);
      for (let j = -3; j <= 3; j++) {
        box(j * 0.048, 1.061, 0, 0.044, 0.05, 0.045, [teal, pink, cream][(j + 3) % 3], ball);
        for (const s of [-1, 1])
          box(j * 0.048 + s * 0.008, 1.065, 0.02, 0.005, 0.005, 0.005, black, ball);
      }
    });
    for (let j = 0; j < 3; j++)
      box(-0.34, 0.818 + j * 0.016, 0.5, 0.077, 0.007, 0.077, j % 2 ? teal : pink, round);
    // Short loops of black monitor cable running back to the divider.
    for (let j = 0; j < 2; j++)
      for (let k = 0; k < 11; k++) {
        const a = ((k + 0.5) * Math.PI) / 11;
        box(
          0.286 + Math.cos(a) * 0.133,
          0.796 + Math.sin(a) * 0.116,
          0.31 + j * 0.025,
          0.043,
          0.006,
          0.006,
          black,
          cube,
          0,
          0,
          a - Math.PI / 2,
        );
      }
    box(-0.34, 0.897, 0.5, 0.074, 0.218, 0.074, cream, round);
    box(-0.34, 1.018, 0.5, 0.076, 0.052, 0.076, "#d72942", round);
    box(-0.26, 0.89, 0.296, 0.15, 0.174, 0.129, white, ball);
    for (const s of [-1, 1]) {
      box(-0.26 + s * 0.077, 0.883, 0.299, 0.049, 0.113, 0.061, white, ball, 0, 0, s * 0.43);
      box(-0.26 + s * 0.026, 0.913, 0.351, 0.012, 0.014, 0.011, "#4973b5", ball);
      box(-0.26 + s * 0.042, 0.891, 0.347, 0.027, 0.013, 0.009, pink, ball);
    }
    box(0, 0.634, 1.16, 0.425, 0.36, 0.17, cream, ball);
    for (const s of [-1, 1]) box(s * 0.13, 0.783, 1.18, 0.123, 0.134, 0.081, cream, ball);
  }
  // Each wing has a pedestal on the right and an open steel frame on the left.
  clusters.forEach(([x, z, a], row) =>
    at(x, 0, z, a, () => {
      shadow(0, 0, 3.8, 3.8);
      box(0, 0.375, 0, 0.122, 0.744, 0.122, wood, round);
      for (let seat = 0; seat < 3; seat++)
        at(0, 0, 0, (seat * Math.PI * 2) / 3, () => {
          const index = row * 3 + seat;
          // Move the desktop contents without rotating the furniture.
          const id = index === 1 ? 5 : index === 5 ? 1 : index;
          box(0, 0.754, 0, 1, 1, 1, wood, top);
          block(0, 0.43, 1.07, 0.55);
          box(0, 0.701, 0.48, 0.586, 0.021, 0.354, wood);
          box(0, 0.41, 0.293, 0.66, 0.61, 0.023, wood);
          at(0, 0, 0, -Math.PI / 6, () => {
            block(0.54, 0.247, 1.08, 0.494);
            box(0.53, 0.981, 0, 0.923, 0.36, 0.017, divider, soft);
            for (const x of [0.135, 0.909]) box(x, 0.806, 0, 0.046, 0.052, 0.036, steel, soft);
            box(0.86, 0.375, 0.246, 0.373, 0.741, 0.453, wood);
            box(0.86, 0.391, 0.475, 0.358, 0.682, 0.01, "#785f48");
            for (let j = 0; j < 3; j++) {
              box(0.86, 0.166 + j * 0.222, 0.485, 0.352, 0.216, 0.024, wood, soft);
              box(0.86, 0.212 + j * 0.222, 0.51, 0.117, 0.013, 0.025, steel, soft);
            }
            box(0.99, 0.68, 0.501, 0.024, 0.01, 0.024, steel, round, Math.PI / 2);
          });
          at(0, 0, 0, Math.PI / 6, () => {
            block(-0.54, 0.247, 1.08, 0.494);
            for (const z of [0.036, 0.461]) box(-1.037, 0.39, z, 0.034, 0.735, 0.031, black);
            box(-1.037, 0.031, 0.25, 0.034, 0.037, 0.45, black);
          });
          if (id === 1) windowDesk();
          else {
            if (id % 5 === 0 || id % 5 === 3) laptop(false);
            else if (id % 5 !== 4) at(0, 0, 0.231, 0, () => pc(id % 4 === 0));
            else box(0.04, 0.804, 0.446, 0.325, 0.033, 0.226, steel, soft, 0, 0.08);
            if (id % 3 !== 2)
              at(id % 2 ? -0.586 : 0.586, 0, 0.613, id % 2 ? 0.49 : -0.49, () =>
                books(2 + (id % 4)),
              );
            if (id % 4 !== 2)
              at(id % 2 ? 0.56 : -0.56, 0, 0.58, 0, () => {
                const c = [teal, white, navy, pink][id % 4];
                box(0, 0.89, 0, 0.076, 0.205, 0.076, c, round);
                box(0, 1, 0, 0.078, 0.02, 0.078, steel, round);
                box(0, 1.017, 0, 0.068, 0.02, 0.068, c, round);
              });
            if (id % 3 === 0) {
              box(0.32, 0.84, 0.39, 0.161, 0.105, 0.094, "#faf1c3", soft);
              box(0.32, 0.906, 0.39, 0.076, 0.045, 0.023, white, soft, 0.18);
            }
            if (id === 7) {
              box(0.412, 0.914, 0.47, 0.25, 0.269, 0.197, black, ball);
              box(0.412, 0.945, 0.554, 0.21, 0.196, 0.111, white, ball);
              box(0.412, 0.952, 0.615, 0.133, 0.083, 0.09, "#f79324", ball);
              for (const s of [-1, 1])
                box(0.412 + s * 0.037, 1.002, 0.598, 0.018, 0.019, 0.021, black, ball);
            }
          }
          at(
            ((index % 3) - 1) * 0.05,
            0,
            chairOffset(index),
            Math.PI + (((index * 5) % 7) - 3) * 0.068,
            () => chair(false),
          );
        });
    }),
  );
  for (const x of [4.54, 10.48, -6.54]) {
    block(x, x < 0 ? -4.51 : -4.1, 0.57, 0.54, true);
    if (x < 0) {
      box(x, 0.914, -4.51, 0.57, 1.81, 0.52, "#41444c", soft);
      for (let i = 0; i < 10; i++) box(x, 0.18 + i * 0.153, -4.242, 0.48, 0.114, 0.028, black);
    } else {
      box(x, 1.016, -4.1, 0.571, 2.019, 0.473, white, soft);
      for (let i = 0; i < 7; i++)
        box(x, 1.704 + i * 0.04, -3.86, 0.488, 0.025, 0.022, "#41444c", cube, 0.26);
      for (let i = 0; i < 22; i++)
        box(x - 0.23 + i * 0.022, 0.376, -3.86, 0.009, 0.639, 0.019, "#b0b3b9");
      box(x, 1.521, -3.861, 0.147, 0.079, 0.018, sign("26 °C", "#546274", "#cffafa"));
    }
  }
  at(1.7, 0, 4.46, Math.PI, () => {
    block(0, 0, 1.08, 0.6);
    box(0, 0.42, 0, 1.08, 0.84, 0.6, wood);
    box(0, 1.12, 0, 0.36, 0.56, 0.37, white, soft);
    box(0, 1.12, 0.19, 0.29, 0.36, 0.02, "#abb5be");
    for (const s of [-1, 1])
      box(0.065 * s, 1.2, 0.22, 0.046, 0.065, 0.04, s > 0 ? navy : "#cf5050");
    for (const [x, y] of [
      [0, 1.65],
      [-0.76, 0.26],
      [-1.16, 0.26],
    ]) {
      box(x, y, 0, 0.33, 0.49, 0.33, "#94bad6", round);
      for (const dy of [-0.19, -0.13, 0.13, 0.19])
        box(x, y + dy, 0, 0.35, 0.03, 0.35, "#789fbc", round);
      box(x, y + 0.27, 0, 0.1, 0.08, 0.1, navy, round);
      block(x, 0, 0.36, 0.36);
    }
  });
  // Meeting table, chairs and cable to the screen.
  block(7.82, -0.78, 1.45, 5.75);
  shadow(7.82, -0.78, 3.4, 8.7);
  box(7.82, 0.75, -0.78, 1.45, 0.07, 5.75, "#ece3cc");
  for (const x of [7.18, 8.46])
    for (const z of [-3.5, -0.78, 1.92]) box(x, 0.36, z, 0.082, 0.72, 0.082, white);
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++)
      at(7.82 + s * 1.096, 0, -2.6 + i * 1.29, (-s * Math.PI) / 2, () => chair(true));
  at(7.8, 0, -3.2, 0, () => pc(false));
  for (let j = 0; j < 80; j++)
    box(
      7.87 + Math.sin(j * 0.22) * 0.08,
      0.794,
      -2.7 + j * 0.05,
      0.013,
      0.013,
      0.059,
      black,
      cube,
      0,
      Math.cos(j * 0.22) * 0.34,
    );
  box(7.9, 0.813, 1.34, 0.13, 0.05, 0.26, white, soft);
  for (const x of [7.87, 7.93])
    for (const z of [1.27, 1.34, 1.41]) box(x, 0.84, z, 0.013, 0.003, 0.024, black);
  at(7.68, 0, -4.09, 0, () => {
    block(0, 0, 1.85, 0.46, true);
    exhibit(253, 0, 1.57, 0, 1.85);
    for (const s of [-1, 1]) {
      box(s * 0.75, 0.53, -0.07, 0.041, 1.06, 0.04, black);
      box(s * 0.75, 0.04, -0.07, 0.05, 0.06, 0.6, black);
    }
  });
  at(7.64, 0, 4.27, Math.PI, () => {
    block(0, 0, 2.5, 0.94);
    shadow(0, 0, 3.5, 1.8);
    box(0, 0.25, 0, 2.5, 0.42, 0.89, black, soft);
    for (const s of [-1, 1]) {
      seat("沙发", 0.55 * s, 0.46, 0.18, 1.08);
      box(0.55 * s, 0.69, -0.31, 1.08, 0.69, 0.28, "#383639", soft, -0.16);
      box(1.16 * s, 0.48, 0, 0.22, 0.37, 0.91, black, soft);
    }
  });
  at(10.91, 0, -0.38, -Math.PI / 2, () => {
    block(0, 0.25, 6.5, 0.5, true);
    shadow(0, 0.35, 10, 1.05);
    box(0, 1.18, 0, 6.5, 2.36, 0.05, "#deddd6");
    for (let j = 0; j <= 5; j++) box(-3.25 + j * 1.3, 1.18, 0.24, 0.032, 2.36, 0.48, white);
    for (const y of [0.05, 0.84, 1.34, 1.84, 2.34]) box(0, y, 0.24, 6.5, 0.035, 0.48, white);
    for (let i = 0; i < 5; i++)
      at(-2.6 + i * 1.3, 0, 0, 0, () => {
        for (const s of [-1, 1]) {
          box(0.315 * s, 0.445, 0.463, 0.62, 0.754, 0.033, tan);
          box(0.065 * s, 0.686, 0.5, 0.023, 0.135, 0.043, steel);
        }
        for (const y of [0.84, 1.34, 1.84]) shadow(0, 0.24, 1.82, 0.55, y + 0.02);
      });
    // Five bays; paired plaques sit on the shelf rather than floating.
    exhibit(301, -2.76, 2.019, 0.216, 0.405, [29, 340, 67, 46]);
    exhibit(301, -2.98, 1.555, 0.24, 0.26, [30, 426, 38, 57], 0.35);
    exhibit(216, -2.49, 1.52, 0.225, 0.426);
    exhibit(301, -1.598, 2.046, 0.23, 0.494, [246, 330, 80, 56]);
    exhibit(301, -0.997, 2.046, 0.23, 0.494, [346, 330, 80, 56]);
    exhibit(172, -0.305, 2.046, 0.23, 0.494);
    exhibit(302, 0.305, 2.046, 0.23, 0.494, [295, 218, 201, 134]);
    exhibit(182, -0.305, 1.546, 0.23, 0.494);
    exhibit(176, 0.305, 1.546, 0.23, 0.494);
    exhibit(157, 0.993, 2.046, 0.23, 0.494);
    exhibit(302, 1.606, 2.046, 0.23, 0.494, [860, 211, 213, 132]);
    exhibit(152, 0.993, 1.546, 0.23, 0.494);
    exhibit(302, 1.611, 1.498, 0.25, 0.397, [873, 493, 167, 104], 0.233);
    exhibit(301, 2.282, 2.046, 0.23, 0.494, [959, 329, 77, 53]);
    exhibit(142, 2.282, 1.546, 0.23, 0.494);
    exhibit(146, 2.89, 1.546, 0.23, 0.494);
    trophy();
    for (const x of [-2.66, 2.48])
      for (let j = 0; j < 6; j++)
        box(x, 0.87 + j * 0.021, 0.26, 0.39, 0.02, 0.28, j % 2 ? navy : white, cube, 0, j * 0.04);
    box(0.42, 1.041, 0.27, 0.32, 0.36, 0.3, "#b7cc53", ball);
    box(0.42, 1.009, 0.402, 0.137, 0.14, 0.077, oak, ball);
    for (const s of [-1, 1]) box(0.42 + s * 0.05, 1.11, 0.398, 0.024, 0.024, 0.024, black, ball);
    box(-0.08, 0.974, 0.27, 0.37, 0.22, 0.28, "#aacfe8", ball);
    box(-0.08, 1.025, 0.28, 0.32, 0.193, 0.28, white, ball);
  });
  for (const [geo, group] of batches)
    for (const [mat, items] of group) {
      const mesh = new T.InstancedMesh(geo, mat, items.length);
      items.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = mat !== ceiling && mat !== shade && mat !== divider;
      mesh.receiveShadow = mat !== ceiling;
      scene.add(mesh);
    }
  scene.add(new T.HemisphereLight(0xfffaff, 0xdad5cf, 1.96));
  const sun = new T.DirectionalLight(0xcde6ff, 1.08);
  sun.position.set(0, 14, -4);
  sun.target.position.set(3, 0, 1);
  scene.add(sun.target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -11,
    right: 11,
    top: 11,
    bottom: -11,
    near: 1,
    far: 25,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.016;
  sun.shadow.radius = 3;
  scene.add(sun);
  for (const x of [-4, 2, 8])
    for (const z of [-2, 2]) {
      const l = new T.PointLight(0xfff5e7, 4, 6, 1.6);
      l.position.set(x, 3, z);
      scene.add(l);
    }
  return {
    walls,
    seats,
    cameraWalls,
    targets,
    dispose() {
      sun.shadow.dispose();
      for (const t of textures) t.dispose();
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          o.material.dispose();
          if (o instanceof T.InstancedMesh) o.dispose();
        }
      });
    },
  };
}
