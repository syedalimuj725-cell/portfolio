/* Engraved brass name plates: the house's buttons. Real objects in the room, lit by it;
   engine.js lays a transparent, keyboard-friendly <button> over each one. */
import * as THREE from "../vendor/three/build/three.module.js";
import { makeBeveledBox, createObjectOutlineRim } from "./geometry.js";

export function makeEngravedPlaqueTex(label, { blade = false } = {}) {
  const w = 512;
  const h = blade ? 176 : 144;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  // Brushed antique brass base gradient
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0.0, "#eed492");
  g.addColorStop(0.45, "#dbb060");
  g.addColorStop(1.0, "#c08d3e");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Fine horizontal brushed-metal hairline grain
  for (let y = 0; y < h; y += 2) {
    const a = ((y * 17) % 11) / 11;
    ctx.fillStyle = a > 0.5 ? "rgba(255,244,210,0.08)" : "rgba(60,36,10,0.06)";
    ctx.fillRect(0, y, w, 1);
  }

  // Dark bronze beveled outer rim & engraved hairline border
  ctx.strokeStyle = "#33200a";
  ctx.lineWidth = blade ? 8 : 6;
  ctx.strokeRect(4, 4, w - 8, h - 8);
  ctx.strokeStyle = "rgba(255,242,200,0.52)";
  ctx.lineWidth = 2;
  ctx.strokeRect(11, 11, w - 22, h - 22);
  ctx.strokeStyle = "#4d3212";
  ctx.lineWidth = 2;
  ctx.strokeRect(15, 15, w - 30, h - 30);

  // Four corner brass mounting screws
  [[28, 28], [w - 28, 28], [28, h - 28], [w - 28, h - 28]].forEach(([sx, sy]) => {
    ctx.fillStyle = "#5b3c14";
    ctx.beginPath();
    ctx.arc(sx, sy, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ecd191";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sx - 3.5, sy - 1.5);
    ctx.lineTo(sx + 3.5, sy + 1.5);
    ctx.stroke();
  });

  // Engraved bold serif lettering — for Hallway blade signs, wrap two-word names onto 2 large lines
  // so lettering stays crisp & readable from the front door at 375x812
  const text = String(label || "").toUpperCase();
  const lines = (blade && text.includes(" ")) ? text.split(" ") : [text];
  let fontSize = blade ? (lines.length > 1 ? 66 : 70) : 54;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  while (fontSize > 28) {
    ctx.font = `700 ${fontSize}px Georgia, "Times New Roman", serif`;
    const maxW = Math.max(...lines.map((ln) => ctx.measureText(ln).width));
    if (maxW <= w - (blade ? 64 : 90)) break;
    fontSize -= 2;
  }

  const lineGap = fontSize * 1.04;
  const startY = h * 0.52 - ((lines.length - 1) * lineGap) * 0.5;
  lines.forEach((ln, idx) => {
    const ly = startY + idx * lineGap;
    ctx.fillStyle = "rgba(255,244,208,0.62)";
    ctx.fillText(ln, w * 0.5, ly + 2);
    ctx.fillStyle = "#1a0f04";
    ctx.fillText(ln, w * 0.5, ly);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// A mounted plate, `width` metres wide, centred on `pos` and facing +z turned by `rotY`.
// Returns its group, face material, glowing rim and the 4 world corners the button is laid over.
export function makeNamePlate({ label, width, pos, rotY = 0, highTier = true }) {
  const height = width * (144 / 512);
  const tex = makeEngravedPlaqueTex(label);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.34,
    metalness: 0.42,
    emissive: 0xffd584,
    emissiveMap: tex,
    emissiveIntensity: 0.24,
  });
  const group = new THREE.Group();
  group.position.copy(pos);
  group.rotation.y = rotY;
  const back = new THREE.Mesh(
    makeBeveledBox(width + 0.03, height + 0.03, 0.022, 0.006, highTier),
    new THREE.MeshStandardMaterial({ color: 0x4a3114, roughness: 0.5, metalness: 0.55 })
  );
  back.castShadow = true;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  face.position.z = 0.0125;
  face.receiveShadow = true;
  const rim = createObjectOutlineRim(width + 0.05, height + 0.05, { zOffset: 0.014, highTier });
  group.add(back, face, rim.group);
  group.updateMatrixWorld(true);
  const x = width * 0.5 + 0.015, y = height * 0.5 + 0.015;
  const corners = [[-x, y], [x, y], [x, -y], [-x, -y]].map(([cx, cy]) => new THREE.Vector3(cx, cy, 0.013).applyMatrix4(group.matrixWorld));
  return { group, mat, tex, rim, corners };
}
