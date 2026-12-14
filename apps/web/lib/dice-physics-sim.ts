import * as CANNON from "cannon-es";
import * as THREE from "three";
import {
  dot,
  getPolyhedronMesh,
  type PolyhedronMesh,
} from "@/lib/polyhedron-3d";

export type DieLabelMode = "standard" | "percentile-tens" | "percentile-ones";

export interface PhysicsDieSpec {
  id: string;
  meshSides: number; // 4, 6, 8, 10, 12, 20
  labelMode: DieLabelMode;
  targetValue: number; // Authoritative backend roll (1..sides, or 1..100 for percentile)
  isDiscarded: boolean;
  isCrit: boolean;
  isFumble: boolean;
}

export interface PoseFrame {
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
}

export interface SimulatedDieResult {
  spec: PhysicsDieSpec;
  mesh: PolyhedronMesh;
  /** For d6..d20: label per face index. Empty for d4. */
  faceLabels: string[];
  /** For d4: label per vertex index (0..3), read at the top apex. */
  vertexLabels: string[];
  frames: PoseFrame[];
}

export interface SimulationOutput {
  dice: SimulatedDieResult[];
  frameCount: number;
  dt: number;
  bounds: { halfX: number; halfZ: number };
}

const PERCENTILE_TENS = [
  "00",
  "10",
  "20",
  "30",
  "40",
  "50",
  "60",
  "70",
  "80",
  "90",
] as const;

const PERCENTILE_ONES = [
  "0",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
] as const;

/**
 * Deterministic seeded PRNG (Mulberry32) so physics throws are organic and varied
 * per rollId without relying on server roundtrips.
 */
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildConvexShape(mesh: PolyhedronMesh): CANNON.ConvexPolyhedron {
  const vertices = mesh.vertices.map((v) => new CANNON.Vec3(v.x, v.y, v.z));
  const faces = mesh.faces.map((f) => [...f.vertices]);
  const normals = mesh.faces.map(
    (f) => new CANNON.Vec3(f.normal.x, f.normal.y, f.normal.z),
  );
  return new CANNON.ConvexPolyhedron({ vertices, faces, normals });
}

function resolveTargetLabel(
  sides: number,
  targetValue: number,
  labelMode: DieLabelMode,
): { targetLabel: string; complementLabel: string | null; pool: string[] } {
  if (labelMode === "percentile-tens") {
    const clamped = Math.max(1, Math.min(100, targetValue));
    const tensDigit = clamped === 100 ? 0 : Math.floor(clamped / 10);
    const targetLabel = `${tensDigit}0`;
    const compDigit = (9 - tensDigit + 10) % 10;
    return {
      targetLabel,
      complementLabel: `${compDigit}0`,
      pool: [...PERCENTILE_TENS],
    };
  }

  if (labelMode === "percentile-ones") {
    const clamped = Math.max(1, Math.min(100, targetValue));
    const onesDigit = clamped % 10;
    const targetLabel = String(onesDigit);
    const compDigit = 9 - onesDigit;
    return {
      targetLabel,
      complementLabel: String(compDigit),
      pool: [...PERCENTILE_ONES],
    };
  }

  const clamped = Math.max(1, Math.min(sides, targetValue));
  const targetLabel = String(clamped);
  const complementLabel = String(sides + 1 - clamped);
  const pool: string[] = [];
  for (let n = 1; n <= sides; n += 1) {
    pool.push(String(n));
  }
  return { targetLabel, complementLabel, pool };
}

function assignFaceLabelsForLandedPose(
  mesh: PolyhedronMesh,
  finalQuat: THREE.Quaternion,
  targetValue: number,
  labelMode: DieLabelMode,
  rng: () => number,
): { faceLabels: string[]; vertexLabels: string[] } {
  // Top-read d4: find which of the 4 vertices ended up as the highest (+Y) apex
  if (mesh.sides === 4) {
    let bestVertex = 0;
    let bestY = -Infinity;
    for (let vIdx = 0; vIdx < mesh.vertices.length; vIdx += 1) {
      const v = mesh.vertices[vIdx]!;
      const worldV = new THREE.Vector3(v.x, v.y, v.z).applyQuaternion(
        finalQuat,
      );
      if (worldV.y > bestY) {
        bestY = worldV.y;
        bestVertex = vIdx;
      }
    }

    const clamped = Math.max(1, Math.min(4, targetValue));
    const targetStr = String(clamped);
    const others = ["1", "2", "3", "4"].filter((s) => s !== targetStr);
    // Shuffle remaining 3 numbers
    for (let i = others.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = others[i]!;
      others[i] = others[j]!;
      others[j] = tmp;
    }

    const vertexLabels = new Array<string>(4).fill("1");
    vertexLabels[bestVertex] = targetStr;
    let cursor = 0;
    for (let vIdx = 0; vIdx < 4; vIdx += 1) {
      if (vIdx !== bestVertex) {
        vertexLabels[vIdx] = others[cursor] ?? "1";
        cursor += 1;
      }
    }
    return { faceLabels: [], vertexLabels };
  }

  // d6, d8, d10, d12, d20: find which face normal points closest to +Y (straight up)
  let landedFace = 0;
  let bestUpDot = -Infinity;
  for (let fIdx = 0; fIdx < mesh.faces.length; fIdx += 1) {
    const n = mesh.faces[fIdx]!.normal;
    const worldN = new THREE.Vector3(n.x, n.y, n.z).applyQuaternion(finalQuat);
    if (worldN.y > bestUpDot) {
      bestUpDot = worldN.y;
      landedFace = fIdx;
    }
  }

  // Find opposite face (normal pointing closest to -landedNormal, i.e. resting on table)
  const landedNormal = mesh.faces[landedFace]!.normal;
  let oppositeFace = -1;
  let lowestDot = Infinity;
  for (let fIdx = 0; fIdx < mesh.faces.length; fIdx += 1) {
    if (fIdx === landedFace) continue;
    const d = dot(mesh.faces[fIdx]!.normal, landedNormal);
    if (d < lowestDot) {
      lowestDot = d;
      oppositeFace = fIdx;
    }
  }

  const { targetLabel, complementLabel, pool } = resolveTargetLabel(
    mesh.sides,
    targetValue,
    labelMode,
  );

  const faceLabels = new Array<string>(mesh.faces.length).fill("");
  const used = new Set<string>();

  faceLabels[landedFace] = targetLabel;
  used.add(targetLabel);

  if (
    oppositeFace >= 0 &&
    complementLabel &&
    complementLabel !== targetLabel &&
    pool.includes(complementLabel)
  ) {
    faceLabels[oppositeFace] = complementLabel;
    used.add(complementLabel);
  }

  const remaining = pool.filter((item) => !used.has(item));
  for (let i = remaining.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = remaining[i]!;
    remaining[i] = remaining[j]!;
    remaining[j] = tmp;
  }

  let remIdx = 0;
  for (let fIdx = 0; fIdx < mesh.faces.length; fIdx += 1) {
    if (!faceLabels[fIdx]) {
      faceLabels[fIdx] = remaining[remIdx] ?? "1";
      remIdx += 1;
    }
  }

  return { faceLabels, vertexLabels: [] };
}

export function computeTableBounds(aspectRatio: number): {
  halfX: number;
  halfZ: number;
} {
  // Matched to camera at (0, 21.5, 5.8) looking at (0, 0, 0.3) with fov = 38 deg
  const halfZ = 6.1;
  const halfX = Math.max(4.6, Math.min(12.2, halfZ * aspectRatio * 0.84));
  return { halfX, halfZ };
}

/**
 * Runs a full rigid-body Cannon-es simulation in memory (~2-4ms) and maps
 * each settled top face to the authoritative backend roll result.
 */
export function simulateDiceThrow(
  specs: PhysicsDieSpec[],
  seed: number,
  aspectRatio: number,
): SimulationOutput {
  const rng = createRng(seed);
  const bounds = computeTableBounds(aspectRatio);
  const { halfX, halfZ } = bounds;

  const world = new CANNON.World({
    gravity: new CANNON.Vec3(0, -34, 0),
    allowSleep: false,
  });
  world.broadphase = new CANNON.NaiveBroadphase();
  (world.solver as CANNON.GSSolver).iterations = 14;

  const floorMat = new CANNON.Material("floor");
  const wallMat = new CANNON.Material("wall");
  const diceMat = new CANNON.Material("dice");

  world.addContactMaterial(
    new CANNON.ContactMaterial(floorMat, diceMat, {
      friction: 0.44,
      restitution: 0.42,
    }),
  );
  world.addContactMaterial(
    new CANNON.ContactMaterial(wallMat, diceMat, {
      friction: 0.14,
      restitution: 0.62,
    }),
  );
  world.addContactMaterial(
    new CANNON.ContactMaterial(diceMat, diceMat, {
      friction: 0.24,
      restitution: 0.56,
    }),
  );

  // Table floor at y = 0 (normal +Y)
  const floorBody = new CANNON.Body({ mass: 0, material: floorMat });
  floorBody.addShape(new CANNON.Plane());
  floorBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(floorBody);

  // 4 invisible table walls matching the visible viewport tray
  const addWall = (px: number, pz: number, rotY: number) => {
    const wall = new CANNON.Body({ mass: 0, material: wallMat });
    wall.addShape(new CANNON.Plane());
    wall.position.set(px, 0, pz);
    wall.quaternion.setFromEuler(0, rotY, 0);
    world.addBody(wall);
  };
  addWall(-halfX, 0, Math.PI / 2); // Left wall (normal +X)
  addWall(halfX, 0, -Math.PI / 2); // Right wall (normal -X)
  addWall(0, -halfZ, 0); // Top/North wall (normal +Z)
  addWall(0, halfZ, Math.PI); // Bottom/South wall (normal -Z)

  // Alternate throw side (from bottom-left or bottom-right corner across the table, like Roll20)
  const fromLeft = rng() < 0.65;
  const dirX = fromLeft ? 1 : -1;

  const bodies: Array<{ body: CANNON.Body; mesh: PolyhedronMesh; spec: PhysicsDieSpec }> =
    [];

  specs.forEach((spec, idx) => {
    const mesh = getPolyhedronMesh(spec.meshSides);
    const shape = buildConvexShape(mesh);

    const body = new CANNON.Body({
      mass: 1.2,
      material: diceMat,
      linearDamping: 0.14,
      angularDamping: 0.14,
    });
    body.addShape(shape);

    // Stagger spawn positions in a cluster near the throw corner so dice never overlap
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const spawnX =
      -dirX * Math.max(2.2, halfX - 1.8) +
      dirX * col * 1.65 +
      (rng() - 0.5) * 0.35;
    const spawnZ =
      Math.max(1.8, halfZ - 1.6) - row * 1.65 + (rng() - 0.5) * 0.35;
    const spawnY = 3.1 + (idx % 4) * 0.65 + rng() * 0.4;

    body.position.set(spawnX, spawnY, spawnZ);

    // Random initial orientation
    const initEuler = new THREE.Euler(
      rng() * Math.PI * 2,
      rng() * Math.PI * 2,
      rng() * Math.PI * 2,
    );
    const initQuat = new THREE.Quaternion().setFromEuler(initEuler);
    body.quaternion.set(initQuat.x, initQuat.y, initQuat.z, initQuat.w);

    // Throw velocity diagonally across the table center
    const speedX = dirX * (11.5 + rng() * 5.5);
    const speedZ = -(7.5 + rng() * 4.8);
    const speedY = -(1.5 + rng() * 2.5);
    body.velocity.set(speedX, speedY, speedZ);

    // Strong multi-axis tumble spin
    const spinSign = () => (rng() < 0.5 ? -1 : 1);
    body.angularVelocity.set(
      spinSign() * (13 + rng() * 11),
      spinSign() * (11 + rng() * 11),
      spinSign() * (13 + rng() * 11),
    );

    world.addBody(body);
    bodies.push({ body, mesh, spec });
  });

  const dt = 1 / 60;
  const maxSteps = 330;
  const minSteps = 75;
  const recorded: PoseFrame[][] = bodies.map(() => []);
  let restStreak = 0;
  let totalFrames = 0;

  for (let step = 0; step < maxSteps; step += 1) {
    world.step(dt);
    totalFrames += 1;

    let allResting = true;
    for (let i = 0; i < bodies.length; i += 1) {
      const b = bodies[i]!.body;
      recorded[i]!.push({
        x: b.position.x,
        y: b.position.y,
        z: b.position.z,
        qx: b.quaternion.x,
        qy: b.quaternion.y,
        qz: b.quaternion.z,
        qw: b.quaternion.w,
      });

      const linSpeedSq = b.velocity.lengthSquared();
      const angSpeedSq = b.angularVelocity.lengthSquared();
      if (linSpeedSq > 0.003 || angSpeedSq > 0.006 || b.position.y > 1.6) {
        allResting = false;
      }
    }

    // Nudge any die stuck balanced on an edge around step 210
    if (step === 210 && !allResting) {
      for (const item of bodies) {
        if (item.body.angularVelocity.lengthSquared() > 0.01) {
          item.body.angularVelocity.x += (rng() - 0.5) * 2.5;
          item.body.angularVelocity.z += (rng() - 0.5) * 2.5;
        }
      }
    }

    if (step >= minSteps && allResting) {
      restStreak += 1;
      if (restStreak >= 12) {
        break;
      }
    } else {
      restStreak = 0;
    }
  }

  const diceResults: SimulatedDieResult[] = bodies.map((item, idx) => {
    const frames = recorded[idx]!;
    const last = frames[frames.length - 1]!;
    const finalQuat = new THREE.Quaternion(
      last.qx,
      last.qy,
      last.qz,
      last.qw,
    );

    const { faceLabels, vertexLabels } = assignFaceLabelsForLandedPose(
      item.mesh,
      finalQuat,
      item.spec.targetValue,
      item.spec.labelMode,
      rng,
    );

    return {
      spec: item.spec,
      mesh: item.mesh,
      faceLabels,
      vertexLabels,
      frames,
    };
  });

  return {
    dice: diceResults,
    frameCount: totalFrames,
    dt,
    bounds,
  };
}

function drawPolygonBorder(
  ctx: CanvasRenderingContext2D,
  cellX: number,
  cellY: number,
  cellW: number,
  cellH: number,
  uvPolygon: Array<{ u: number; v: number }>,
  shrink: number,
  strokeStyle: string,
  lineWidth: number,
) {
  ctx.save();
  ctx.beginPath();
  uvPolygon.forEach((pt, idx) => {
    const su = 0.5 + (pt.u - 0.5) * shrink;
    const sv = 0.5 + (pt.v - 0.5) * shrink;
    const px = cellX + su * cellW;
    const py = cellY + (1 - sv) * cellH;
    if (idx === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  });
  ctx.closePath();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();
}

function createDieAtlasTexture(simDie: SimulatedDieResult): {
  texture: THREE.CanvasTexture;
  cols: number;
  rows: number;
} {
  const faceCount = simDie.mesh.faces.length;
  const cols = faceCount <= 4 ? 2 : faceCount <= 8 ? 4 : 5;
  const rows = Math.ceil(faceCount / cols);
  const cellSize = 220;

  const canvas = document.createElement("canvas");
  canvas.width = cols * cellSize;
  canvas.height = rows * cellSize;
  const ctx = canvas.getContext("2d")!;

  // Rich warm obsidian base across entire atlas so seams never bleed white
  ctx.fillStyle = "#171411";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let fIdx = 0; fIdx < faceCount; fIdx += 1) {
    const face = simDie.mesh.faces[fIdx]!;
    const col = fIdx % cols;
    const row = Math.floor(fIdx / cols);
    const cellX = col * cellSize;
    const cellY = row * cellSize;
    const cx = cellX + cellSize * 0.5;
    const cy = cellY + cellSize * 0.5;

    // Subtle radial depth gradient per face
    const grad = ctx.createRadialGradient(
      cx,
      cy,
      cellSize * 0.06,
      cx,
      cy,
      cellSize * 0.48,
    );
    grad.addColorStop(0, "#2B251F");
    grad.addColorStop(0.72, "#1C1814");
    grad.addColorStop(1, "#120F0D");
    ctx.fillStyle = grad;
    ctx.fillRect(cellX, cellY, cellSize, cellSize);

    // Engraved aged-brass bevel borders matching exact face polygon
    drawPolygonBorder(
      ctx,
      cellX,
      cellY,
      cellSize,
      cellSize,
      face.uvPolygon,
      0.98,
      "#685D4D",
      5,
    );
    drawPolygonBorder(
      ctx,
      cellX,
      cellY,
      cellSize,
      cellSize,
      face.uvPolygon,
      0.9,
      "rgba(201, 151, 62, 0.52)",
      2.2,
    );

    if (simDie.mesh.sides === 4) {
      // Top-read d4: draw the 3 vertex numbers near each corner of the triangle,
      // rotated so the top of each digit points toward its vertex!
      face.vertices.forEach((vIdx, cornerIdx) => {
        const uvCorner = face.uvPolygon[cornerIdx]!;
        const label = simDie.vertexLabels[vIdx] ?? "1";

        // Position 56% from face center toward corner
        const tu = 0.5 + (uvCorner.u - 0.5) * 0.56;
        const tv = 0.5 + (uvCorner.v - 0.5) * 0.56;
        const px = cellX + tu * cellSize;
        const py = cellY + (1 - tv) * cellSize;

        // Canvas angle where "up" (-Y in canvas) points toward (px - cx, py - cy)
        const dx = px - cx;
        const dy = py - cy;
        const angle = Math.atan2(dy, dx) + Math.PI / 2;

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle);
        ctx.font = '700 40px "IBM Plex Mono", Georgia, serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = 4;
        ctx.strokeStyle = "#090807";
        ctx.strokeText(label, 0, 0);
        ctx.fillStyle = "#F4E6CA";
        ctx.fillText(label, 0, 0);
        ctx.restore();
      });
    } else {
      const rawLabel = simDie.faceLabels[fIdx] ?? "1";
      const needsOrientationDot =
        simDie.mesh.sides >= 10 && (rawLabel === "6" || rawLabel === "9");
      const displayLabel = needsOrientationDot ? `${rawLabel}.` : rawLabel;

      const fontSize =
        simDie.mesh.sides === 20
          ? 52
          : simDie.mesh.sides === 12
            ? 60
            : simDie.mesh.sides === 10
              ? rawLabel.length >= 2
                ? 50
                : 58
              : simDie.mesh.sides === 8
                ? 62
                : 74;

      ctx.save();
      ctx.font = `700 ${fontSize}px "IBM Plex Mono", Georgia, serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#090807";
      ctx.strokeText(displayLabel, cx, cy + 2);
      ctx.fillStyle = "#F4E6CA";
      ctx.fillText(displayLabel, cx, cy + 2);
      ctx.restore();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;

  return { texture, cols, rows };
}

export function buildThreeDieMesh(simDie: SimulatedDieResult): {
  mesh3d: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  dispose: () => void;
} {
  const { texture, cols, rows } = createDieAtlasTexture(simDie);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  simDie.mesh.faces.forEach((face, fIdx) => {
    const col = fIdx % cols;
    const row = Math.floor(fIdx / cols);

    const mapAtlasUv = (lu: number, lv: number): [number, number] => {
      const u = (col + lu) / cols;
      const v = 1 - (row + (1 - lv)) / rows;
      return [u, v];
    };

    // Fan triangulation of convex face polygon (3, 4, or 5 vertices)
    const v0 = simDie.mesh.vertices[face.vertices[0]!]!;
    const [u0, vv0] = mapAtlasUv(face.uvs[0]!.u, face.uvs[0]!.v);

    for (let k = 1; k < face.vertices.length - 1; k += 1) {
      const v1 = simDie.mesh.vertices[face.vertices[k]!]!;
      const v2 = simDie.mesh.vertices[face.vertices[k + 1]!]!;
      const [u1, vv1] = mapAtlasUv(face.uvs[k]!.u, face.uvs[k]!.v);
      const [u2, vv2] = mapAtlasUv(face.uvs[k + 1]!.u, face.uvs[k + 1]!.v);

      positions.push(v0.x, v0.y, v0.z, v1.x, v1.y, v1.z, v2.x, v2.y, v2.z);
      normals.push(
        face.normal.x,
        face.normal.y,
        face.normal.z,
        face.normal.x,
        face.normal.y,
        face.normal.z,
        face.normal.x,
        face.normal.y,
        face.normal.z,
      );
      uvs.push(u0, vv0, u1, vv1, u2, vv2);
    }
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));

  const material = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.34,
    metalness: 0.18,
  });

  const mesh3d = new THREE.Mesh(geometry, material);
  mesh3d.castShadow = true;
  mesh3d.receiveShadow = true;

  return {
    mesh3d,
    material,
    dispose: () => {
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
