export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Vec2 {
  u: number;
  v: number;
}

export interface PolyhedronFace {
  vertices: number[];
  normal: Vec3;
  center: Vec3;
  tangentU: Vec3;
  tangentV: Vec3;
  uvs: Vec2[];
  uvPolygon: Vec2[];
}

export interface PolyhedronMesh {
  sides: number;
  vertices: Vec3[];
  faces: PolyhedronFace[];
}

export function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

export function scaleVec(v: Vec3, s: number): Vec3 {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

export function sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function add(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function buildFaces(
  vertices: Vec3[],
  rawFaces: number[][],
  isQuadSquare = false,
): PolyhedronFace[] {
  return rawFaces.map((indices) => {
    const center: Vec3 = { x: 0, y: 0, z: 0 };
    for (const idx of indices) {
      const v = vertices[idx]!;
      center.x += v.x;
      center.y += v.y;
      center.z += v.z;
    }
    center.x /= indices.length;
    center.y /= indices.length;
    center.z /= indices.length;

    const a = vertices[indices[0]!]!;
    const b = vertices[indices[1]!]!;
    const c = vertices[indices[2]!]!;
    let normal = normalize(cross(sub(b, a), sub(c, a)));

    // Ensure strict CCW outward winding (required by Three.js FrontSide & CANNON.ConvexPolyhedron)
    let ordered = [...indices];
    if (dot(normal, center) < 0) {
      ordered = ordered.reverse();
      normal = { x: -normal.x, y: -normal.y, z: -normal.z };
    }

    // Build orthonormal tangent basis on the face plane
    let upTarget: Vec3;
    if (isQuadSquare && ordered.length === 4) {
      const midTop = scaleVec(
        add(vertices[ordered[2]!]!, vertices[ordered[3]!]!),
        0.5,
      );
      upTarget = sub(midTop, center);
    } else {
      // Note: for d10 kites, ensure the pole vertex (0 or 1) is used as the "up" apex
      const poleIdx = ordered.find((idx) => idx === 0 || idx === 1);
      const apexVertex =
        !isQuadSquare && ordered.length === 4 && poleIdx !== undefined
          ? vertices[poleIdx]!
          : vertices[ordered[0]!]!;
      upTarget = sub(apexVertex, center);
    }

    // Project upTarget onto the face plane just in case
    const upProj = sub(upTarget, scaleVec(normal, dot(upTarget, normal)));
    const tangentV = normalize(upProj);
    // Right-handed basis on face: tangentU x tangentV = normal => tangentU = tangentV x normal
    const tangentU = normalize(cross(tangentV, normal));

    const planarCoords = ordered.map((idx) => {
      const rel = sub(vertices[idx]!, center);
      return {
        x: dot(rel, tangentU),
        y: dot(rel, tangentV),
      };
    });

    let maxRadius = 0.001;
    for (const pt of planarCoords) {
      const r = Math.hypot(pt.x, pt.y);
      if (r > maxRadius) maxRadius = r;
    }

    // Scale planar coordinates uniformly into [0.08, 0.92] UV space centered at (0.5, 0.5)
    const uvScale = 0.42 / maxRadius;
    const uvs: Vec2[] = planarCoords.map((pt) => ({
      u: 0.5 + pt.x * uvScale,
      v: 0.5 + pt.y * uvScale,
    }));

    return {
      vertices: ordered,
      normal,
      center,
      tangentU,
      tangentV,
      uvs,
      uvPolygon: uvs,
    };
  });
}

function createD4(): PolyhedronMesh {
  const radius = 1.22;
  const vertices = [
    { x: 1, y: 1, z: 1 },
    { x: 1, y: -1, z: -1 },
    { x: -1, y: 1, z: -1 },
    { x: -1, y: -1, z: 1 },
  ].map((v) => scaleVec(normalize(v), radius));

  const rawFaces = [
    [0, 2, 1],
    [0, 1, 3],
    [0, 3, 2],
    [1, 2, 3],
  ];

  return { sides: 4, vertices, faces: buildFaces(vertices, rawFaces) };
}

function createD6(): PolyhedronMesh {
  const half = 0.76;
  const vertices: Vec3[] = [
    { x: -half, y: -half, z: half },
    { x: half, y: -half, z: half },
    { x: half, y: half, z: half },
    { x: -half, y: half, z: half },
    { x: -half, y: -half, z: -half },
    { x: half, y: -half, z: -half },
    { x: half, y: half, z: -half },
    { x: -half, y: half, z: -half },
  ];

  const rawFaces = [
    [0, 1, 2, 3],
    [5, 4, 7, 6],
    [4, 0, 3, 7],
    [1, 5, 6, 2],
    [3, 2, 6, 7],
    [4, 5, 1, 0],
  ];

  return { sides: 6, vertices, faces: buildFaces(vertices, rawFaces, true) };
}

function createD8(): PolyhedronMesh {
  const radius = 1.12;
  const vertices: Vec3[] = [
    { x: radius, y: 0, z: 0 },
    { x: -radius, y: 0, z: 0 },
    { x: 0, y: radius, z: 0 },
    { x: 0, y: -radius, z: 0 },
    { x: 0, y: 0, z: radius },
    { x: 0, y: 0, z: -radius },
  ];

  const rawFaces = [
    [2, 4, 0],
    [2, 1, 4],
    [3, 1, 4],
    [3, 4, 0],
    [2, 0, 5],
    [2, 5, 1],
    [3, 5, 1],
    [3, 0, 5],
  ];

  return { sides: 8, vertices, faces: buildFaces(vertices, rawFaces) };
}

function createD10(): PolyhedronMesh {
  // Exact coplanar pentagonal trapezohedron:
  // With poles at +/-H and equator radius R, the 4 kite vertices are strictly coplanar
  // if and only if h = H * (1 - cos(pi/5)) / (1 + cos(pi/5)).
  const R = 1.02;
  const H = 1.02;
  const c = Math.cos(Math.PI / 5);
  const h = H * ((1 - c) / (1 + c));

  const vertices: Vec3[] = [
    { x: 0, y: H, z: 0 }, // 0: top pole
    { x: 0, y: -H, z: 0 }, // 1: bottom pole
  ];

  for (let i = 0; i < 10; i += 1) {
    const angle = (i * Math.PI) / 5;
    const y = i % 2 === 0 ? h : -h;
    vertices.push({
      x: Math.cos(angle) * R,
      y,
      z: Math.sin(angle) * R,
    });
  }

  const rawFaces: number[][] = [];
  for (let i = 0; i < 5; i += 1) {
    const a = 2 + i * 2;
    const b = 2 + ((i * 2 + 1) % 10);
    const cIdx = 2 + ((i * 2 + 2) % 10);
    const d = 2 + ((i * 2 + 3) % 10);
    rawFaces.push([0, a, b, cIdx]);
    rawFaces.push([1, d, cIdx, b]);
  }

  return { sides: 10, vertices, faces: buildFaces(vertices, rawFaces) };
}

function createD20(): PolyhedronMesh {
  const radius = 1.06;
  const phi = (1 + Math.sqrt(5)) / 2;
  const vertices = [
    { x: -1, y: phi, z: 0 },
    { x: 1, y: phi, z: 0 },
    { x: -1, y: -phi, z: 0 },
    { x: 1, y: -phi, z: 0 },
    { x: 0, y: -1, z: phi },
    { x: 0, y: 1, z: phi },
    { x: 0, y: -1, z: -phi },
    { x: 0, y: 1, z: -phi },
    { x: phi, y: 0, z: -1 },
    { x: phi, y: 0, z: 1 },
    { x: -phi, y: 0, z: -1 },
    { x: -phi, y: 0, z: 1 },
  ].map((v) => scaleVec(normalize(v), radius));

  const rawFaces = [
    [0, 11, 5],
    [0, 5, 1],
    [0, 1, 7],
    [0, 7, 10],
    [0, 10, 11],
    [1, 5, 9],
    [5, 11, 4],
    [11, 10, 2],
    [10, 7, 6],
    [7, 1, 8],
    [3, 9, 4],
    [3, 4, 2],
    [3, 2, 6],
    [3, 6, 8],
    [3, 8, 9],
    [4, 9, 5],
    [2, 4, 11],
    [6, 2, 10],
    [8, 6, 7],
    [9, 8, 1],
  ];

  return { sides: 20, vertices, faces: buildFaces(vertices, rawFaces) };
}

function createD12(): PolyhedronMesh {
  const radius = 1.05;
  const ico = createD20();
  const vertices = ico.faces.map((f) => scaleVec(normalize(f.center), radius));

  const rawFaces: number[][] = [];
  for (let vIdx = 0; vIdx < ico.vertices.length; vIdx += 1) {
    const faceIndices: number[] = [];
    for (let fIdx = 0; fIdx < ico.faces.length; fIdx += 1) {
      if (ico.faces[fIdx]!.vertices.includes(vIdx)) {
        faceIndices.push(fIdx);
      }
    }

    const axis = normalize(ico.vertices[vIdx]!);
    const ref: Vec3 =
      Math.abs(axis.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
    const tangent = normalize(cross(ref, axis));
    const bitangent = cross(axis, tangent);

    faceIndices.sort((a, b) => {
      const va = vertices[a]!;
      const vb = vertices[b]!;
      const angleA = Math.atan2(dot(va, bitangent), dot(va, tangent));
      const angleB = Math.atan2(dot(vb, bitangent), dot(vb, tangent));
      return angleA - angleB;
    });

    rawFaces.push(faceIndices);
  }

  return { sides: 12, vertices, faces: buildFaces(vertices, rawFaces) };
}

const MESH_CACHE = new Map<number, PolyhedronMesh>();

export function getPolyhedronMesh(sides: number): PolyhedronMesh {
  const supported =
    sides === 4 ||
    sides === 6 ||
    sides === 8 ||
    sides === 10 ||
    sides === 12 ||
    sides === 20
      ? sides
      : 20;

  const cached = MESH_CACHE.get(supported);
  if (cached) return cached;

  let mesh: PolyhedronMesh;
  switch (supported) {
    case 4:
      mesh = createD4();
      break;
    case 6:
      mesh = createD6();
      break;
    case 8:
      mesh = createD8();
      break;
    case 10:
      mesh = createD10();
      break;
    case 12:
      mesh = createD12();
      break;
    default:
      mesh = createD20();
      break;
  }

  MESH_CACHE.set(supported, mesh);
  return mesh;
}

export function parseFormulaSides(formula: string): {
  count: number;
  sides: number;
} {
  const match = /(\d*)d(\d+)/i.exec(formula.replace(/\s+/g, ""));
  if (!match) {
    return { count: 1, sides: 20 };
  }
  return {
    count: match[1] ? Number.parseInt(match[1], 10) : 1,
    sides: Number.parseInt(match[2] ?? "20", 10),
  };
}
