import * as T from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Metres, looking into 305 from the corridor. Each angle points one seat
// out from the hub, the other two rotate by 120 degrees.
export const clusters = [
  [-5.42, -2.35, Math.PI / 2],
  [-1.28, -3.3, 0],
  [3.43, -2.35, -Math.PI / 2],
  [-1.15, 0, Math.PI],
  [-5.42, 1.68, Math.PI / 2],
  [-1.15, 3.49, Math.PI],
  [3.43, 1.65, -Math.PI / 2],
] as const;

export function worktop() {
  // Draw one third of a Y desk in plan. The two straight sides meet the
  // adjacent desktops and the inner sweep leaves space for the chair.
  const s = new T.Shape();
  s.moveTo(0, 0);
  s.lineTo(0.935, -0.54);
  s.quadraticCurveTo(0.96, -0.554, 0.945, -0.58);
  s.lineTo(0.715, -0.978);
  s.quadraticCurveTo(0.694, -1.015, 0.65, -0.99);
  s.lineTo(0.208, -0.735);
  s.bezierCurveTo(0.08, -0.661, -0.08, -0.661, -0.208, -0.735);
  s.lineTo(-0.65, -0.99);
  s.quadraticCurveTo(-0.694, -1.015, -0.715, -0.978);
  s.lineTo(-0.945, -0.58);
  s.quadraticCurveTo(-0.96, -0.554, -0.935, -0.54);
  s.closePath();
  const raw = new T.ExtrudeGeometry(s, { depth: 0.031, bevelEnabled: false, curveSegments: 8 });
  raw.rotateX(-Math.PI / 2);
  const geo = mergeVertices(raw);
  raw.dispose();
  const { position, uv, normal } = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      z = position.getZ(i);
    uv.setXY(i, 0.5 + x * 0.49, Math.abs(normal.getY(i)) > 0.5 ? z * 0.97 : position.getY(i) * 3);
  }
  geo.userData.custom = true;
  return geo;
}

// The two chairs facing across the window aisle are tucked in.
export function chairOffset(index: number) {
  return index === 3 || index === 9 ? 0.935 : 1.04 + 0.054 * (index % 4);
}
