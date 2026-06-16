// Hardcoded building templates.
//
// A template is a named collection of cells, each expressed as a RELATIVE
// offset coordinate (dq, dr) from the tile the user clicks, together with the
// color/label that cell should receive. These shapes are authored here in code
// editable by the end user.
//
// Color values reference the alliance palette in lib/hex.ts so templates stay
// in sync with the rest of the app.

import type { LucideIcon } from "lucide-react"
import {
  Castle,
  Crosshair,
  Home,
  Tractor,
  Warehouse,
  Tent,
} from "lucide-react"

import { ALLIANCE_COLORS } from "@/lib/hex"

// Friendly aliases into the shared palette.
const RED = ALLIANCE_COLORS[0].value // HQ Red
const BLUE = ALLIANCE_COLORS[1].value // Inf Blue
const GOLD = ALLIANCE_COLORS[2].value // Res Gold
const GREEN = ALLIANCE_COLORS[3].value // Farm Green
const SLATE = ALLIANCE_COLORS[7].value // Wall Slate

export type TemplateCell = {
  /** relative axial offset from the clicked tile */
  dq: number
  dr: number
  color: string
  label: string
  blocked?: boolean
}

export type Template = {
  id: string
  name: string
  description: string
  icon: LucideIcon
  cells: TemplateCell[]
}

// The six pointy-top neighbor directions, reused for ring shapes.
const RING: Array<[number, number]> = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
]

/** Helper: a center cell plus a full ring of six neighbors. */
function flower(
  center: Omit<TemplateCell, "dq" | "dr">,
  ring: Omit<TemplateCell, "dq" | "dr">,
): TemplateCell[] {
  return [
    { dq: 0, dr: 0, ...center },
    ...RING.map(([dq, dr]) => ({ dq, dr, ...ring })),
  ]
}

export const TEMPLATES: Template[] = [
  {
    id: "ally",
    name: "Ally",
    description: "Allied HQ",
    icon: Home,
    cells: [
    // Middle Row (3 tiles)
    { dq: -1, dr: 0, color: GOLD, label: "AL" },
    { dq: 0, dr: 0, color: GREEN, label: "AL" }, // Center Anchor
    { dq: 1, dr: 0, color: GOLD, label: "AL" },
    
    // Top Row (2 tiles)
    { dq: 0, dr: -1, color: GOLD, label: "AL" },
    { dq: 1, dr: -1, color: GOLD, label: "AL" },

    // Bottom Row (2 tiles)
    { dq: -1, dr: 1, color: GOLD, label: "AL" },
    { dq: 0, dr: 1, color: GOLD, label: "AL" },
  ],
  },
{
  id: "headquarters",
  name: "Headquarter",
  description: "HQ core with 6 surrounding tiles.",
  icon: Castle,
  cells: [
    // Middle Row (3 tiles)
    { dq: -1, dr: 0, color: BLUE, label: "HQ" },
    { dq: 0, dr: 0, color: RED, label: "HQ" }, // Center Anchor
    { dq: 1, dr: 0, color: BLUE, label: "HQ" },
    
    // Top Row (2 tiles)
    { dq: 0, dr: -1, color: BLUE, label: "HQ" },
    { dq: 1, dr: -1, color: BLUE, label: "HQ" },

    // Bottom Row (2 tiles)
    { dq: -1, dr: 1, color: BLUE, label: "HQ" },
    { dq: 0, dr: 1, color: BLUE, label: "HQ" },
  ],
},        
  {
    id: "fortress",
    name: "Fortress",
    description: "Walled keep — seven defensive tiles.",
    icon: Tent,
    cells: flower(
      { color: SLATE, label: "KEEP" },
      { color: SLATE, label: "WALL" },
    ),
  },
  {
    id: "rally",
    name: "Rally Point",
    description: "Command center with four rally spokes.",
    icon: Crosshair,
    cells: [
      { dq: 0, dr: 0, color: RED, label: "RP" },
      { dq: 2, dr: 0, color: GOLD, label: "R1" },
      { dq: -2, dr: 0, color: GOLD, label: "R2" },
      { dq: 0, dr: 2, color: GOLD, label: "R3" },
      { dq: 0, dr: -2, color: GOLD, label: "R4" },
    ],
  },
  {
    id: "farmline",
    name: "Farm Line",
    description: "Three adjacent resource farms.",
    icon: Tractor,
    cells: [
      { dq: -1, dr: 0, color: GREEN, label: "FRM" },
      { dq: 0, dr: 0, color: GREEN, label: "FRM" },
      { dq: 1, dr: 0, color: GREEN, label: "FRM" },
    ],
  },
  {
    id: "depot",
    name: "Supply Depot",
    description: "Storage core with two flanking warehouses.",
    icon: Warehouse,
    cells: [
      { dq: 0, dr: 0, color: GOLD, label: "DEP" },
      { dq: 1, dr: 0, color: SLATE, label: "WH" },
      { dq: -1, dr: 1, color: SLATE, label: "WH" },
    ],
  },
]

export function getTemplate(id: string): Template | undefined {
  return TEMPLATES.find((t) => t.id === id)
}
