"use client"

import * as React from "react"

import {
  GRID_SIZE,
  gridWorldBounds,
  hexToWorld,
  tileKey,
  type TileMap,
  type Viewport,
} from "@/lib/hex"
import { cn } from "@/lib/utils"

const MM_WIDTH = 196

type MiniMapProps = {
  view: Viewport
  width: number
  height: number
  tiles: TileMap
  /** Jump the main viewport so it centers on the given world point. */
  onJumpWorld: (worldX: number, worldY: number) => void
}

export function MiniMap({
  view,
  width,
  height,
  tiles,
  onJumpWorld,
}: MiniMapProps) {
  const bounds = React.useMemo(() => gridWorldBounds(), [])
  const mmHeight = Math.round((MM_WIDTH * bounds.height) / bounds.width)

  const toMiniX = (worldX: number) =>
    ((worldX - bounds.minX) / bounds.width) * MM_WIDTH
  const toMiniY = (worldY: number) =>
    ((worldY - bounds.minY) / bounds.height) * mmHeight

  // Current visible-world rectangle.
  const vLeft = (0 - view.x) / view.zoom
  const vRight = (width - view.x) / view.zoom
  const vTop = (0 - view.y) / view.zoom
  const vBottom = (height - view.y) / view.zoom

  const boxX = toMiniX(vLeft)
  const boxY = toMiniY(vTop)
  const boxW = toMiniX(vRight) - boxX
  const boxH = toMiniY(vBottom) - boxY

  // Clamp the indicator inside the minimap frame.
  const clampedX = Math.max(0, Math.min(boxX, MM_WIDTH))
  const clampedY = Math.max(0, Math.min(boxY, mmHeight))
  const clampedW = Math.max(4, Math.min(boxW, MM_WIDTH - clampedX))
  const clampedH = Math.max(4, Math.min(boxH, mmHeight - clampedY))

  // Overview dots for painted tiles (skip when the map is unrealistically large).
  const dots = React.useMemo(() => {
    const keys = Object.keys(tiles)
    if (keys.length === 0 || keys.length > 8000) return []
    return keys.map((k) => {
      const [q, r] = k.split(",").map(Number)
      const w = hexToWorld(q, r)
      return {
        key: k,
        x: toMiniX(w.x),
        y: toMiniY(w.y),
        color: tiles[tileKey(q, r)].blocked
          ? "#1f2937"
          : tiles[tileKey(q, r)].color,
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tiles])

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = (e.clientX - rect.left) / rect.width
    const py = (e.clientY - rect.top) / rect.height
    onJumpWorld(
      bounds.minX + px * bounds.width,
      bounds.minY + py * bounds.height,
    )
  }

  return (
    <div className="rounded-lg border border-foreground/10 bg-background/85 p-2 shadow-md backdrop-blur">
      <p className="mb-1.5 text-center text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {GRID_SIZE - 1} × {GRID_SIZE - 1}
      </p>
      <svg
        width={MM_WIDTH}
        height={mmHeight}
        className={cn("block cursor-pointer rounded")}
        onClick={handleClick}
        role="img"
        aria-label="Mini-map. Click to jump the view."
      >
        <rect
          x={0}
          y={0}
          width={MM_WIDTH}
          height={mmHeight}
          rx={3}
          className="fill-muted"
        />
        {dots.map((d) => (
          <rect
            key={d.key}
            x={d.x - 1}
            y={d.y - 1}
            width={2.5}
            height={2.5}
            fill={d.color}
          />
        ))}
        <rect
          x={clampedX}
          y={clampedY}
          width={clampedW}
          height={clampedH}
          fill="rgba(37, 99, 235, 0.18)"
          stroke="#2563eb"
          strokeWidth={1.5}
          rx={2}
        />
      </svg>
    </div>
  )
}
