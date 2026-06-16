// Hexagonal grid math using an axial coordinate system (q, r).
// Pointy-top hexagons.

export const GRID_SIZE = 1000 // 1000 x 1000 logical grid (q, r in [0, GRID_SIZE - 1])
export const HEX_SIZE = 16 // world-unit radius (center to corner)

const SQRT3 = Math.sqrt(3)

export type Axial = { q: number; r: number }

export type TileData = {
  label: string
  color: string
  blocked: boolean
  stampId?: string
}

export type TileMap = Record<string, TileData>

export type Viewport = {
  /** pan offset in screen pixels */
  x: number
  y: number
  /** zoom multiplier applied to world units */
  zoom: number
}

export function tileKey(q: number, r: number): string {
  return `${q},${r}`
}

/** Offset coordinate -> world-space pixel center (before pan/zoom). */
export function hexToWorld(q: number, r: number, size = HEX_SIZE) {
  // Pointy-top Even-Q Offset layout
  const x = size * SQRT3 * (q + 0.5 * (r % 2));
  const y = size * 1.5 * r;
  return {x , y };
}

/** World-space pixel -> Offset coordinate. */
export function worldToHex(x: number, y: number, size = HEX_SIZE): Axial {
// Reverse of the hexToWorld logic
  const r = Math.round(y / (size * 1.5));
  const q = Math.round((x / (size * SQRT3)) - 0.5 * (r % 2));
  return { q, r };
}

/** Round fractional axial coordinates to the nearest valid hex. */
export function hexRound(qf: number, rf: number): Axial {
  // convert axial -> cube
  let x = qf
  let z = rf
  let y = -x - z

  let rx = Math.round(x)
  let ry = Math.round(y)
  let rz = Math.round(z)

  const dx = Math.abs(rx - x)
  const dy = Math.abs(ry - y)
  const dz = Math.abs(rz - z)

  if (dx > dy && dx > dz) {
    rx = -ry - rz
  } else if (dy > dz) {
    ry = -rx - rz
  } else {
    rz = -rx - ry
  }

  return { q: rx, r: rz }
}

/** The six corner offsets (world units) for a pointy-top hex of the given size. */
export function hexCorners(size = HEX_SIZE): Array<{ x: number; y: number }> {
  const corners: Array<{ x: number; y: number }> = []
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30)
    corners.push({ x: size * Math.cos(angle), y: size * Math.sin(angle) })
  }
  return corners
}

/** Pre-built "points" string for a hex centered at the origin (world units). */
export function hexPointsString(size = HEX_SIZE): string {
  return hexCorners(size)
    .map((c) => `${c.x.toFixed(3)},${c.y.toFixed(3)}`)
    .join(" ")
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/**
 * Compute which axial coordinates are visible inside the screen viewport.
 * Includes a small padding ring so panning doesn't reveal blank edges.
 */
export function visibleTiles(
  view: Viewport,
  width: number,
  height: number,
  size = HEX_SIZE,
  padding = 2,
): Axial[] {
  if (width <= 0 || height <= 0) return []

// screen -> world (mapping viewport coordinates to world space)
  const worldLeft = (0 - view.x) / view.zoom;
  const worldRight = (width - view.x) / view.zoom;
  const worldTop = (0 - view.y) / view.zoom;
  const worldBottom = (height - view.y) / view.zoom;

  // Calculate the range of columns (q) and rows (r) based on Even-Q offset math
  const qMin = Math.max(0, Math.floor(worldLeft / (size * 1.5)) - padding);
  const qMax = Math.min(GRID_SIZE - 1, Math.ceil(worldRight / (size * 1.5)) + padding);
  
  const rMin = Math.max(0, Math.floor(worldTop / (size * SQRT3)) - padding);
  const rMax = Math.min(GRID_SIZE - 1, Math.ceil(worldBottom / (size * SQRT3)) + padding);

  const tiles: Axial[] = [];

  // Nested loop creates the rectangular grid structure
  for (let q = qMin; q <= qMax; q++) {
    for (let r = rMin; r <= rMax; r++) {
      tiles.push({ q, r });
    }
  }

  return tiles;
}

/**
 * Minimum zoom so that the number of visible tiles stays bounded.
 * Keeps rendering performant on the 1000x1000 grid.
 */
export function minZoomFor(
  width: number,
  height: number,
  maxVisible = 10000,
  size = HEX_SIZE,
): number {
  if (width <= 0 || height <= 0) return 0.2
  // visible ≈ (W*H) / (sqrt3*size*z * 1.5*size*z)
  const z = Math.sqrt((width * height) / (SQRT3 * 1.5 * size * size * maxVisible))
  return z
}

/** Pick a readable text color (black/white) for a given hex background. */
export function readableTextColor(hex: string): string {
  const c = hex.replace("#", "")
  if (c.length !== 6) return "#000000"
  const r = parseInt(c.slice(0, 2), 16)
  const g = parseInt(c.slice(2, 4), 16)
  const b = parseInt(c.slice(4, 6), 16)
  // relative luminance
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return lum > 0.6 ? "#111827" : "#ffffff"
}

/** Alliance-standard color palette (data colors, not UI theme tokens). */
export const ALLIANCE_COLORS: Array<{ name: string; value: string }> = [
  { name: "Red", value: "#dc2626" },
  { name: "Blue", value: "#2563eb" },
  { name: "Gold", value: "#ca8a04" },
  { name: "Green", value: "#16a34a" },
  { name: "Amber", value: "#d97706" },
  { name: "Teal", value: "#0d9488" },
  { name: "Rose", value: "#db2777" },
  { name: "Slate", value: "#475569" },
]

/**
 * The six axial neighbor directions (pointy-top), ordered clockwise from the
 * east-northeast neighbor. Useful for building relative template shapes.
 */
export const HEX_DIRECTIONS: ReadonlyArray<Axial> = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
]

/** Center the viewport on a given hex, returning a new pan offset. */
export function centerOn(
  q: number,
  r: number,
  width: number,
  height: number,
  zoom: number,
): { x: number; y: number } {
  const c = hexToWorld(q, r)
  return { x: width / 2 - c.x * zoom, y: height / 2 - c.y * zoom }
}

/** The hex at the center of the current viewport. */
export function viewCenterHex(
  view: Viewport,
  width: number,
  height: number,
): Axial {
  const wx = (width / 2 - view.x) / view.zoom
  const wy = (height / 2 - view.y) / view.zoom
  return worldToHex(wx, wy)
}

/** World-space bounding box of the entire grid (the four extreme corners). */
export function gridWorldBounds(size = HEX_SIZE) {
  const corners = [
    hexToWorld(0, 0, size),
    hexToWorld(GRID_SIZE - 1, 0, size),
    hexToWorld(0, GRID_SIZE - 1, size),
    hexToWorld(GRID_SIZE - 1, GRID_SIZE - 1, size),
  ]
  const xs = corners.map((c) => c.x)
  const ys = corners.map((c) => c.y)
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  const maxX = Math.max(...xs)
  const maxY = Math.max(...ys)
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY }
}
/** Convert Odd-R Pointy-Top offset coordinates to Cube coordinates. */
export function offsetToCube(q: number, r: number) {
  const x = q - ((r - (r & 1)) / 2)
  const z = r
  const y = -x - z
  return { x, y, z }
}

/** Convert Cube coordinates back to Odd-R Pointy-Top offset coordinates. */
export function cubeToOffset(x: number, z: number) {
  const q = x + ((z - (z & 1)) / 2)
  const r = z;
  return { q, r };
}