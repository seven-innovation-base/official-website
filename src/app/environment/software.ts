import * as T from "three";

// CPU fallback for browsers without WebGL 2. Flatten static instances once,
// then rasterize only visible faces into a small depth-buffered canvas.
type Material = T.MeshLambertMaterial | T.MeshBasicMaterial;
type Vertex = { x: number; y: number; z: number; u: number; v: number };
type Face = { a: Vertex; b: Vertex; c: Vertex; mat: Material; color: number; light: number };
type Pixels = { data: Uint8ClampedArray; width: number; height: number };
const vertex = (): Vertex => ({ x: 0, y: 0, z: 0, u: 0, v: 0 });
export function softwareRenderer(canvas: HTMLCanvasElement, scene: T.Scene) {
  const ctx = canvas.getContext("2d", { alpha: false })!;
  const faces: Face[] = [],
    cache = new WeakMap<T.Texture, Pixels>();
  const batches: { bounds: T.Sphere; start: number; end: number }[] = [];
  const frustum = new T.Frustum();
  const cube = new T.BoxGeometry(),
    cylinder = new T.CylinderGeometry(0.5, 0.5, 1, 8),
    sphere = new T.SphereGeometry(0.5, 8, 6);
  const m = new T.Matrix4(),
    normal = new T.Matrix3(),
    n = new T.Vector3(),
    p = new T.Vector3();
  scene.updateMatrixWorld();
  for (const mesh of scene.children) {
    if (!(mesh instanceof T.Mesh)) continue;
    const mat = mesh.material as Material;
    if (mat.depthWrite === false) continue;
    const geo =
      mesh.geometry.userData.custom || mesh.geometry instanceof T.PlaneGeometry
        ? mesh.geometry
        : mesh.geometry instanceof T.CylinderGeometry
          ? cylinder
          : mesh.geometry instanceof T.SphereGeometry
            ? sphere
            : cube;
    const { position, uv, normal: normals } = geo.attributes;
    const index = geo.index!;
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    for (let i = 0; i < (mesh instanceof T.InstancedMesh ? mesh.count : 1); i++) {
      if (mesh instanceof T.InstancedMesh) {
        mesh.getMatrixAt(i, m);
        m.premultiply(mesh.matrixWorld);
      } else m.copy(mesh.matrixWorld);
      const range = {
        bounds: geo.boundingSphere!.clone().applyMatrix4(m),
        start: faces.length,
        end: faces.length,
      };
      batches.push(range);
      normal.getNormalMatrix(m);
      const points: Vertex[] = [];
      for (let j = 0; j < position.count; j++) {
        p.fromBufferAttribute(position, j).applyMatrix4(m);
        points.push({
          x: p.x,
          y: p.y,
          z: p.z,
          u: uv.getX(j) * (mat.map?.repeat.x ?? 1),
          v: (1 - uv.getY(j)) * (mat.map?.repeat.y ?? 1),
        });
      }
      for (let j = 0; j < index.count; j += 3) {
        const k = index.getX(j);
        n.fromBufferAttribute(normals, k).applyNormalMatrix(normal);
        const light =
          mat instanceof T.MeshBasicMaterial ? 1 : 0.86 + 0.13 * n.y - 0.055 * n.x + 0.036 * n.z;
        faces.push({
          a: points[k],
          b: points[index.getX(j + 1)],
          c: points[index.getX(j + 2)],
          mat,
          color: mat.color.getHex(),
          light,
        });
      }
      range.end = faces.length;
    }
  }
  cube.dispose();
  cylinder.dispose();
  sphere.dispose();
  function texture(t: T.Texture) {
    let pixels = cache.get(t);
    const source = t.image as HTMLImageElement | HTMLCanvasElement | null;
    if (!pixels && source?.width) {
      const el = document.createElement("canvas");
      el.width = source.width;
      el.height = source.height;
      const c = el.getContext("2d")!;
      c.drawImage(source, 0, 0);
      pixels = c.getImageData(0, 0, el.width, el.height);
      cache.set(t, pixels);
    }
    return pixels;
  }
  let w = 0,
    h = 0,
    frame: ImageData,
    depth: Float32Array;
  function setSize(width: number, height: number, still = false) {
    const scale = Math.min(1, Math.sqrt((still ? 1750000 : 390000) / Math.max(1, width * height)));
    if (w === Math.floor(width * scale) && h === Math.floor(height * scale)) return;
    w = canvas.width = Math.max(1, Math.round(width * scale));
    h = canvas.height = Math.max(1, Math.round(height * scale));
    frame = ctx.createImageData(w, h);
    depth = new Float32Array(w * h);
  }
  const transform = new T.Matrix4(),
    e = transform.elements;
  function project(src: Vertex, out: Vertex) {
    const { x, y, z } = src;
    out.x = e[0] * x + e[4] * y + e[8] * z + e[12];
    out.y = e[1] * x + e[5] * y + e[9] * z + e[13];
    out.z = e[3] * x + e[7] * y + e[11] * z + e[15];
    out.u = src.u;
    out.v = src.v;
  }
  function triangle(a: Vertex, b: Vertex, c: Vertex, f: Face) {
    const area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
    if (area >= -0.01) return;
    const left = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x))),
      right = Math.min(w - 1, Math.floor(Math.max(a.x, b.x, c.x)));
    const top = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y))),
      bottom = Math.min(h - 1, Math.floor(Math.max(a.y, b.y, c.y)));
    if (left > right || top > bottom) return;
    const pixels = f.mat.map ? texture(f.mat.map) : undefined,
      buf = frame.data;
    const r = f.color >> 16,
      g = (f.color >> 8) & 255,
      blue = f.color & 255;
    const dx = (c.y - a.y) / area,
      dy = (a.x - c.x) / area,
      ex = (a.y - b.y) / area,
      ey = (b.x - a.x) / area;
    for (let y = top; y <= bottom; y++) {
      let u = (left - a.x) * dx + (y - a.y) * dy,
        v = (left - a.x) * ex + (y - a.y) * ey;
      for (let x = left; x <= right; x++, u += dx, v += ex) {
        const t = 1 - u - v;
        if (t < 0 || u < 0 || v < 0) continue;
        const z = t * a.z + u * b.z + v * c.z,
          i = y * w + x;
        if (z <= depth[i]) continue;
        depth[i] = z;
        let red = r,
          green = g,
          bval = blue;
        if (pixels) {
          const s = (t * a.u + u * b.u + v * c.u) / z,
            q = (t * a.v + u * b.v + v * c.v) / z;
          const k =
            4 *
            (Math.floor((q - Math.floor(q)) * pixels.height) * pixels.width +
              Math.floor((s - Math.floor(s)) * pixels.width));
          red = pixels.data[k];
          green = pixels.data[k + 1];
          bval = pixels.data[k + 2];
        }
        buf[i * 4] = red * f.light;
        buf[i * 4 + 1] = green * f.light;
        buf[i * 4 + 2] = bval * f.light;
        buf[i * 4 + 3] = 255;
      }
    }
  }
  const input = [vertex(), vertex(), vertex()],
    out = [vertex(), vertex(), vertex(), vertex()];
  function render(camera: T.PerspectiveCamera) {
    transform.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    depth.fill(0);
    frame.data.fill(240);
    const near = camera.near;
    frustum.setFromProjectionMatrix(transform);
    for (const { bounds, start, end } of batches) {
      if (!frustum.intersectsSphere(bounds)) continue;
      for (let i = start; i < end; i++) {
        const f = faces[i];
        project(f.a, input[0]);
        project(f.b, input[1]);
        project(f.c, input[2]);
        let count = 0;
        // Clip triangles crossing the eye plane before perspective division.
        for (let j = 0; j < 3; j++) {
          const a = input[j],
            b = input[(j + 1) % 3];
          if (a.z >= near) Object.assign(out[count++], a);
          if (a.z < near !== b.z < near) {
            const d = (near - a.z) / (b.z - a.z),
              o = out[count++];
            o.x = a.x + (b.x - a.x) * d;
            o.y = a.y + (b.y - a.y) * d;
            o.z = near;
            o.u = a.u + (b.u - a.u) * d;
            o.v = a.v + (b.v - a.v) * d;
          }
        }
        if (count < 3) continue;
        for (let k = 0; k < count; k++) {
          const o = out[k];
          o.z = 1 / o.z;
          o.x = ((1 + o.x * o.z) * w) / 2;
          o.y = ((1 - o.y * o.z) * h) / 2;
          o.u *= o.z;
          o.v *= o.z;
        }
        triangle(out[0], out[1], out[2], f);
        if (count === 4) triangle(out[0], out[2], out[3], f);
      }
    }
    ctx.putImageData(frame, 0, 0);
  }
  return { setSize, render };
}
