"use client"

import * as React from "react"

import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import {
  PlannerSidebar,
  type Brush,
  type Tool,
} from "@/components/planner-sidebar"
import { MiniMap } from "@/components/mini-map"
import {
  ALLIANCE_COLORS,
  centerOn,
  clamp,
  GRID_SIZE,
  HEX_SIZE,
  hexPointsString,
  hexToWorld,
  minZoomFor,
  readableTextColor,
  tileKey,
  TileData,
  TileMap,
  viewCenterHex,
  Viewport,
  visibleTiles,
  worldToHex,
  offsetToCube,
  cubeToOffset,
} from "@/lib/hex"
import { getTemplate } from "@/lib/templates"

const STORAGE_KEY = "hex-map-planner:v1"
const HEX_POINTS = hexPointsString(HEX_SIZE)
const MAX_ZOOM = 4
const DRAG_THRESHOLD = 5 // px before a press counts as a pan instead of a click

// Fixed "board" palette so the map looks identical on screen and in PNG exports.
const BOARD_BG = "#eef2f6"
const HEX_EMPTY = "#ffffff"
const HEX_BORDER = "#cbd5e1"
const BLOCKED_BASE = "#334155"
const BLOCKED_HATCH = "#64748b"

const DEFAULT_BRUSH: Brush = {
  color: ALLIANCE_COLORS[1].value, // Inf Blue
  label: "",
  blocked: false,
}

type StoredState = {
  tiles: TileMap
  view: Viewport
  brush?: Brush
  tool?: Tool
  templateId?: string | null
}

type SelectedTiles = Record<string, { q: number; r: number }>

function loadState(): StoredState | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw) as StoredState
  } catch {
    return null
  }
}

// One memoized cell. Re-renders only when its own props change.
const HexCell = React.memo(function HexCell({
  cx,
  cy,
  data,
  showLabel,
}: {
  cx: number
  cy: number
  data: TileData | undefined
  showLabel: boolean
}) {
  const fill = data
    ? data.blocked
      ? "url(#blocked-hatch)"
      : data.color
    : HEX_EMPTY

  return (
    <g transform={`translate(${cx} ${cy})`}>
      <use
        href="#hex"
        fill={fill}
        stroke={HEX_BORDER}
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
      {showLabel && data && !data.blocked && data.label ? (
        <text
          x={0}
          y={0}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={HEX_SIZE * 0.62}
          fontWeight={700}
          fill={readableTextColor(data.color)}
          style={{ pointerEvents: "none", userSelect: "none" }}
        >
          {data.label}
        </text>
      ) : null}
    </g>
  )
})

export function HexPlanner() {
  const containerRef = React.useRef<HTMLDivElement>(null)
  const svgRef = React.useRef<SVGSVGElement>(null)

  const [size, setSize] = React.useState({ w: 0, h: 0 })
  const [tiles, setTiles] = React.useState<TileMap>({})
  const [view, setView] = React.useState<Viewport>({ x: 0, y: 0, zoom: 1.6 })
  const [selectedTiles, setSelectedTiles] = React.useState<SelectedTiles>({})
  const selectedTilesArray = React.useMemo(
    () => Object.values(selectedTiles),
    [selectedTiles],
  )
  const [tool, setTool] = React.useState<Tool>("select")
  const [brush, setBrush] = React.useState<Brush>(DEFAULT_BRUSH)
  const [templateId, setTemplateId] = React.useState<string | null>(null)
  const [jumpValue, setJumpValue] = React.useState("")
  const [hydrated, setHydrated] = React.useState(false)
  const [moveMode, setMoveMode] = React.useState(false)
  const [movingTiles, setMovingTiles] = React.useState<TileMap>({})

  const addSelectedTile = React.useCallback((q: number, r: number) => {
    setSelectedTiles((prev) => ({ ...prev, [tileKey(q, r)]: { q, r } }))
  }, [])

  const selectSingleTile = React.useCallback((q: number, r: number) => {
    setSelectedTiles({ [tileKey(q, r)]: { q, r } })
  }, [])

  const selectTemplateTiles = React.useCallback(
    (q: number, r: number, tpl: ReturnType<typeof getTemplate>) => {
      if (!tpl) return
      const selection: SelectedTiles = {}
      tpl.cells.forEach((cell) => {
        const tileQ = q + cell.dq
        const tileR = r + cell.dr
        if (tileQ < 0 || tileQ >= GRID_SIZE || tileR < 0 || tileR >= GRID_SIZE) return
        selection[tileKey(tileQ, tileR)] = { q: tileQ, r: tileR }
      })
      setSelectedTiles(selection)
    },
    [],
  )

  const clearSelectedTiles = React.useCallback(() => {
    setSelectedTiles({})
  }, [])

  const removeSelectedTile = React.useCallback((q: number, r: number) => {
    setSelectedTiles((prev) => {
      const next = { ...prev }
      delete next[tileKey(q, r)]
      return next
    })
  }, [])

  const selectStampTiles = React.useCallback(
    (q: number, r: number) => {
      const tile = tiles[tileKey(q, r)]
      if (!tile?.stampId) return false

      const stampId = tile.stampId
      const selection: SelectedTiles = {}
      Object.entries(tiles).forEach(([key, data]) => {
        if (data?.stampId === stampId) {
          const [sq, sr] = key.split(",").map(Number)
          selection[key] = { q: sq, r: sr }
        }
      })

      if (Object.keys(selection).length === 0) return false
      setSelectedTiles(selection)
      return true
    },
    [tiles],
  )

  const eraseSelectedTiles = React.useCallback(() => {
    setTiles((t) => {
      const copy = { ...t }
      Object.keys(selectedTiles).forEach((key) => {
        delete copy[key]
      })
      return copy
    })
    clearSelectedTiles()
  }, [selectedTiles, clearSelectedTiles])

  // refs for pointer interaction (avoid stale closures / re-renders)
  const dragState = React.useRef<{
    pointerId: number
    startX: number
    startY: number
    originX: number
    originY: number
    moved: boolean
    selecting?: boolean
    lastTile?: string
    startTile?: string
    startSelected?: boolean
    moving?: boolean
    moveOffset?: { dq: number; dr: number }
  } | null>(null)

  // --- measure container ---
  React.useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0].contentRect
      setSize({ w: rect.width, h: rect.height })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // --- load persisted state once ---
  React.useEffect(() => {
    const stored = loadState()
    if (stored) {
      setTiles(stored.tiles ?? {})
      if (stored.view) setView(stored.view)
      if (stored.brush) setBrush(stored.brush)
      if (stored.tool) setTool(stored.tool)
      if (stored.templateId) setTemplateId(stored.templateId)
    }
    setHydrated(true)
  }, [])

  // center the initial view once we know the container size (only if no saved view)
  const didCenter = React.useRef(false)
  React.useEffect(() => {
    if (!hydrated || didCenter.current || size.w === 0) return
    didCenter.current = true
    const stored = loadState()
    if (stored?.view) return // respect saved view
    setView((v) => ({ ...v, ...centerOn(12, 12, size.w, size.h, v.zoom) }))
  }, [hydrated, size])

  // --- persist (debounced) ---
  React.useEffect(() => {
    if (!hydrated) return
    const id = window.setTimeout(() => {
      try {
        window.localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            tiles,
            view,
            brush,
            tool,
            templateId,
          } satisfies StoredState),
        )
      } catch {
        /* ignore quota errors */
      }
    }, 300)
    return () => window.clearTimeout(id)
  }, [tiles, view, brush, tool, templateId, hydrated])

  const minZoom = React.useMemo(
    () => minZoomFor(size.w, size.h),
    [size.w, size.h],
  )

  // clamp zoom whenever bounds change
  React.useEffect(() => {
    setView((v) => {
      const z = clamp(v.zoom, minZoom, MAX_ZOOM)
      return z === v.zoom ? v : { ...v, zoom: z }
    })
  }, [minZoom])

  // Handle Move tool toggle
  React.useEffect(() => {
    if (tool === "move") {
      if (Object.keys(selectedTiles).length > 0) {
        // Copy selected tiles data into movingTiles
        const tilesCopy: TileMap = {}
        Object.values(selectedTiles).forEach((tile) => {
          const key = tileKey(tile.q, tile.r)
          const tileData = tiles[key]
          if (tileData) {
            tilesCopy[key] = { ...tileData }
          }
        })
        setMovingTiles(tilesCopy)
        setMoveMode(true)
      }
    } else {
      setMoveMode(false)
      setMovingTiles({})
    }
  }, [tool, selectedTiles, tiles])

  const cells = React.useMemo(
    () => visibleTiles(view, size.w, size.h),
    [view, size.w, size.h],
  )

  const showLabels = view.zoom >= 0.85

  const centerHex = React.useMemo(
    () => (size.w > 0 ? viewCenterHex(view, size.w, size.h) : { q: 0, r: 0 }),
    [view, size.w, size.h],
  )

  // --- zoom helpers ---
  const zoomAt = React.useCallback(
    (factor: number, screenX: number, screenY: number) => {
      setView((v) => {
        const newZoom = clamp(v.zoom * factor, minZoom, MAX_ZOOM)
        if (newZoom === v.zoom) return v
        const wx = (screenX - v.x) / v.zoom
        const wy = (screenY - v.y) / v.zoom
        return {
          zoom: newZoom,
          x: screenX - wx * newZoom,
          y: screenY - wy * newZoom,
        }
      })
    },
    [minZoom],
  )

  const handleWheel = React.useCallback(
    (e: React.WheelEvent) => {
      const rect = containerRef.current?.getBoundingClientRect()
      if (!rect) return
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12
      zoomAt(factor, e.clientX - rect.left, e.clientY - rect.top)
    },
    [zoomAt],
  )

  // --- tile mutations ---
  const commitTile = React.useCallback(
    (q: number, r: number, data: TileData) => {
      setTiles((t) => ({ ...t, [tileKey(q, r)]: data }))
    },
    [],
  )

  const eraseTile = React.useCallback((q: number, r: number) => {
    setTiles((t) => {
      const key = tileKey(q, r)
      const existing = t[key]
      if (!existing) return t

      const copy = { ...t }
      const removedKeys = new Set<string>()

      if (existing.stampId) {
        const stampId = existing.stampId
        Object.keys(copy).forEach((k) => {
          if (copy[k]?.stampId === stampId) {
            delete copy[k]
            removedKeys.add(k)
          }
        })
      } else {
        delete copy[key]
        removedKeys.add(key)
      }

      if (removedKeys.size > 0) {
        setSelectedTiles((prev) => {
          const next = { ...prev }
          removedKeys.forEach((k) => delete next[k])
          return next
        })
      }

      return copy
    })
  }, [])

  const createStampId = React.useCallback(
    (tplId: string, q: number, r: number) => `${tplId}:${q}:${r}:${Date.now()}`,
    [],
  )

  const stampTemplate = React.useCallback(
    (q: number, r: number) => {
      const tpl = templateId ? getTemplate(templateId) : undefined
      if (!tpl || !templateId) return

      const stampId = createStampId(templateId, q, r)
      setTiles((t) => {
        const copy = { ...t }
        const anchorCube = offsetToCube(q, r)

        for (const cell of tpl.cells) {
          const targetX = anchorCube.x + cell.dq
          const targetZ = anchorCube.z + cell.dr
          const target = cubeToOffset(targetX, targetZ)

          if (target.q < 0 || target.q >= GRID_SIZE || target.r < 0 || target.r >= GRID_SIZE) continue

          copy[tileKey(target.q, target.r)] = {
            color: cell.color,
            label: cell.label,
            blocked: !!cell.blocked,
            stampId,
          }
        }
        return copy
      })
    },
    [createStampId, templateId],
  )

  const handleTileClick = (q: number, r: number) => {
    if (q < 0 || q >= GRID_SIZE || r < 0 || r >= GRID_SIZE) return
    if (tool === "paint") {
      if (templateId) {
        stampTemplate(q, r)
      } else {
        const existing = tiles[tileKey(q, r)]
        if (existing?.stampId) return
        commitTile(q, r, { ...brush })
      }
      selectSingleTile(q, r)
      return
    }
    if (tool === "erase") {
      eraseTile(q, r)
      return
    }
    if (tool === "hand") {
      return
    }
    // select tool
    const tileKeyValue = tileKey(q, r)
    if (selectedTiles[tileKeyValue]) {
      clearSelectedTiles()
      return
    }
    if (selectStampTiles(q, r)) return
    selectSingleTile(q, r)
    const existing = tiles[tileKeyValue]
    if (existing) {
      setBrush({
        color: existing.color,
        label: existing.label,
        blocked: existing.blocked,
      })
    }
  }

  // Editing the brush also live-edits the currently selected tiles.
  const handleBrushChange = (next: Brush) => {
    setBrush(next)
    if (selectedTilesArray.length > 0) {
      setTiles((t) => {
        const copy = { ...t }
        selectedTilesArray.forEach((tile) => {
          copy[tileKey(tile.q, tile.r)] = {
            color: next.color,
            label: next.label,
            blocked: next.blocked,
          }
        })
        return copy
      })
    }
  }

  const handleToolChange = (next: Tool) => {
    setTool(next)
  }

  const handleTemplateChange = (id: string) => {
    setTemplateId((current) => (current === id ? null : id))
    clearSelectedTiles()
  }

  const clearSelected = () => {
    const visited = new Set<string>()
    selectedTilesArray.forEach((tile) => {
      const key = tileKey(tile.q, tile.r)
      if (!visited.has(key)) {
        visited.add(key)
        eraseTile(tile.q, tile.r)
      }
    })
  }

  const selectedCount = selectedTilesArray.length
  const selectedLabel = selectedCount === 1
    ? `tile ${selectedTilesArray[0].q}, ${selectedTilesArray[0].r}`
    : selectedCount > 1
      ? `${selectedCount} tiles selected`
      : ""

  // --- navigation ---
  const centerOnHex = React.useCallback(
    (q: number, r: number) => {
      setView((v) => ({
        ...v,
        ...centerOn(
          clamp(q, 0, GRID_SIZE - 1),
          clamp(r, 0, GRID_SIZE - 1),
          size.w,
          size.h,
          v.zoom,
        ),
      }))
    },
    [size.w, size.h],
  )

  const centerOnWorld = React.useCallback(
    (wx: number, wy: number) => {
      setView((v) => ({
        ...v,
        x: size.w / 2 - wx * v.zoom,
        y: size.h / 2 - wy * v.zoom,
      }))
    },
    [size.w, size.h],
  )

  const handleJump = (e: React.FormEvent) => {
    e.preventDefault()
    const parts = jumpValue.split(/[, ]+/).map((p) => parseInt(p.trim(), 10))
    if (parts.length >= 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
      centerOnHex(parts[0], parts[1])
    }
  }

  const resetView = () => {
    setView((v) => {
      const zoom = clamp(1.6, minZoom, MAX_ZOOM)
      return { zoom, ...centerOn(12, 12, size.w, size.h, zoom) }
    })
  }

  const clearAll = () => {
    if (
      window.confirm(
        "Clear the entire map? This removes every label and color and cannot be undone.",
      )
    ) {
      setTiles({})
      clearSelectedTiles()
    }
  }

  const saveMap = () => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ tiles, view, brush, tool, templateId } satisfies StoredState),
      )
    } catch {
      /* ignore */
    }
  }

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        clearSelectedTiles()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [clearSelectedTiles])

  // --- pan + click handling ---
  const onPointerDown = (e: React.PointerEvent) => {
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return

    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top
    const wx = (sx - view.x) / view.zoom
    const wy = (sy - view.y) / view.zoom
    const { q, r } = worldToHex(wx, wy)
    const inBounds = q >= 0 && q < GRID_SIZE && r >= 0 && r < GRID_SIZE

    if (e.button === 2) {
      e.preventDefault()
      if (tool === "select") {
        clearSelectedTiles()
        return
      }
      return
    }

    if (e.button !== 0) return

    const selecting = tool === "select" && inBounds
    const erasing = tool === "erase" && inBounds
    const moving = tool === "move" && moveMode
    const key = tileKey(q, r)
    const wasSelected = selecting && !!selectedTiles[key]

    if (selecting && !wasSelected) {
      addSelectedTile(q, r)
    }
    if (erasing) {
      eraseTile(q, r)
    }

    ;(e.target as Element).setPointerCapture?.(e.pointerId)
    dragState.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: view.x,
      originY: view.y,
      moved: false,
      selecting: selecting || erasing,
      moving: moving,
      lastTile: selecting || erasing ? key : undefined,
      startTile: selecting ? key : undefined,
      startSelected: selecting ? wasSelected : undefined,
      moveOffset: moving ? { dq: 0, dr: 0 } : undefined,
    }
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragState.current
    if (!d || d.pointerId !== e.pointerId) return
    const dx = e.clientX - d.startX
    const dy = e.clientY - d.startY
    if (!d.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return
    d.moved = true

    if (d.moving && d.moveOffset) {
      // Calculate the current hex position being dragged to
      const rect = containerRef.current?.getBoundingClientRect()
      if (!rect) return
      const sx = e.clientX - rect.left
      const sy = e.clientY - rect.top
      const wx = (sx - view.x) / view.zoom
      const wy = (sy - view.y) / view.zoom
      const { q: currentQ, r: currentR } = worldToHex(wx, wy)

      // Calculate the starting hex (from first moving tile)
      const firstMovingKey = Object.keys(movingTiles)[0]
      if (firstMovingKey) {
        const [startQ, startR] = firstMovingKey.split(",").map(Number)
        const offsetQ = currentQ - startQ
        const offsetR = currentR - startR
        d.moveOffset = { dq: offsetQ, dr: offsetR }
      }
      return
    }

    if (d.selecting) {
      const rect = containerRef.current?.getBoundingClientRect()
      if (!rect) return
      const sx = e.clientX - rect.left
      const sy = e.clientY - rect.top
      const wx = (sx - view.x) / view.zoom
      const wy = (sy - view.y) / view.zoom
      const { q, r } = worldToHex(wx, wy)
      if (q < 0 || q >= GRID_SIZE || r < 0 || r >= GRID_SIZE) return
      const key = tileKey(q, r)
      if (key !== d.lastTile) {
        if (tool === "erase") {
          eraseTile(q, r)
        } else if (tool === "select") {
          if (templateId) {
            const tpl = getTemplate(templateId)
            if (tpl) selectTemplateTiles(q, r, tpl)
          } else {
            addSelectedTile(q, r)
          }
        }
        d.lastTile = key
      }
      return
    }

    setView((v) => ({ ...v, x: d.originX + dx, y: d.originY + dy }))
  }

  const onPointerUp = (e: React.PointerEvent) => {
    const d = dragState.current
    dragState.current = null
    if (!d || d.pointerId !== e.pointerId) return

    // Handle move mode placement
    if (d.moving && d.moved && d.moveOffset) {
      const { dq, dr } = d.moveOffset
      setTiles((currentTiles) => {
        const copy = { ...currentTiles }
        const toRemove = new Set<string>()

        // Remove the original moving tiles from the source location.
        // If any moving tile belongs to a stamp, remove the full source stamp group.
        Object.entries(movingTiles).forEach(([key]) => {
          const tileData = currentTiles[key]
          if (!tileData) return

          if (tileData.stampId) {
            const stampId = tileData.stampId
            Object.keys(copy).forEach((k) => {
              if (copy[k]?.stampId === stampId) {
                toRemove.add(k)
              }
            })
          } else {
            toRemove.add(key)
          }
        })

        // Identify stamps that will be replaced at the destination and remove them too.
        Object.entries(movingTiles).forEach(([key]) => {
          const [q, r] = key.split(",").map(Number)
          const newQ = q + dq
          const newR = r + dr

          if (newQ >= 0 && newQ < GRID_SIZE && newR >= 0 && newR < GRID_SIZE) {
            const targetKey = tileKey(newQ, newR)
            const targetTile = copy[targetKey]
            if (targetTile?.stampId) {
              const stampId = targetTile.stampId
              Object.keys(copy).forEach((k) => {
                if (copy[k]?.stampId === stampId) {
                  toRemove.add(k)
                }
              })
            }
          }
        })

        toRemove.forEach((k) => delete copy[k])

        // Place moved tiles at new positions.
        Object.entries(movingTiles).forEach(([key, tileData]) => {
          const [q, r] = key.split(",").map(Number)
          const newQ = q + dq
          const newR = r + dr

          if (newQ >= 0 && newQ < GRID_SIZE && newR >= 0 && newR < GRID_SIZE) {
            const newKey = tileKey(newQ, newR)
            copy[newKey] = { ...tileData }
          }
        })

        return copy
      })

      // Clear move mode
      setMoveMode(false)
      setMovingTiles({})
      clearSelectedTiles()
      setTool("select")
      return
    }

    if (d.selecting) {
      if (!d.moved && tool === "select" && d.startTile) {
        const key = d.startTile
        if (d.startSelected) {
          const [q, r] = key.split(",").map(Number)
          removeSelectedTile(q, r)
          return
        }

        const [q, r] = key.split(",").map(Number)
        if (selectStampTiles(q, r)) return
        selectSingleTile(q, r)
        const existing = tiles[key]
        if (existing) {
          setBrush({
            color: existing.color,
            label: existing.label,
            blocked: existing.blocked,
          })
        }
      }
      return
    }
    if (d.moved) return // it was a pan, not a click

    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return
    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top
    const wx = (sx - view.x) / view.zoom
    const wy = (sy - view.y) / view.zoom
    const { q, r } = worldToHex(wx, wy)
    handleTileClick(q, r)
  }

  // --- export current view to PNG ---
  const exportPng = () => {
    const svg = svgRef.current
    if (!svg || size.w === 0) return
    const clone = svg.cloneNode(true) as SVGSVGElement
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg")
    clone.setAttribute("width", String(size.w))
    clone.setAttribute("height", String(size.h))
    clone.setAttribute("viewBox", `0 0 ${size.w} ${size.h}`)

    // strip the live selection outline so the export is clean
    clone.querySelector("[data-selection]")?.remove()

    const bg = document.createElementNS("http://www.w3.org/2000/svg", "rect")
    bg.setAttribute("x", "0")
    bg.setAttribute("y", "0")
    bg.setAttribute("width", String(size.w))
    bg.setAttribute("height", String(size.h))
    bg.setAttribute("fill", BOARD_BG)
    clone.insertBefore(bg, clone.firstChild)

    const xml = new XMLSerializer().serializeToString(clone)
    const svgBlob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" })
    const url = URL.createObjectURL(svgBlob)
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.onload = () => {
      const scale = Math.min(window.devicePixelRatio || 1, 2)
      const canvas = document.createElement("canvas")
      canvas.width = Math.round(size.w * scale)
      canvas.height = Math.round(size.h * scale)
      const ctx = canvas.getContext("2d")
      if (ctx) {
        ctx.scale(scale, scale)
        ctx.drawImage(img, 0, 0)
        canvas.toBlob((blob) => {
          if (blob) {
            const a = document.createElement("a")
            a.href = URL.createObjectURL(blob)
            a.download = `alliance-map-${Date.now()}.png`
            a.click()
            URL.revokeObjectURL(a.href)
          }
        }, "image/png")
      }
      URL.revokeObjectURL(url)
    }
    img.src = url
  }

  // screen-space center of the selected hex (for the selection outline)
  const selectedWorld =
    selectedTilesArray.length === 1
      ? hexToWorld(selectedTilesArray[0].q, selectedTilesArray[0].r)
      : null

  return (
    <div className="flex h-full w-full">
      <PlannerSidebar
        tool={tool}
        onToolChange={handleToolChange}
        brush={brush}
        onBrushChange={handleBrushChange}
        selected={selectedTilesArray.length === 1 ? selectedTilesArray[0] : null}
        selectedCount={selectedCount}
        activeTemplateId={templateId}
        onTemplateChange={handleTemplateChange}
        onClearTile={clearSelected}
        onZoomIn={() => zoomAt(1.25, size.w / 2, size.h / 2)}
        onZoomOut={() => zoomAt(1 / 1.25, size.w / 2, size.h / 2)}
        onResetView={resetView}
        onSave={saveMap}
        onExport={exportPng}
        onClearAll={clearAll}
        zoomPct={Math.round(view.zoom * 100)}
      />

      <div
        ref={containerRef}
        className="relative h-full flex-1 touch-none overflow-hidden"
        style={{ backgroundColor: BOARD_BG }}
      >
        <svg
          ref={svgRef}
          width={size.w}
          height={size.h}
          className="block cursor-grab active:cursor-grabbing"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onWheel={handleWheel}
        >
          <defs>
            <polygon id="hex" points={HEX_POINTS} />
            <pattern
              id="blocked-hatch"
              patternUnits="userSpaceOnUse"
              width={5}
              height={5}
            >
              <rect width={5} height={5} fill={BLOCKED_BASE} />
              <path
                d="M0,5 L5,0 M-1,1 L1,-1 M4,6 L6,4"
                stroke={BLOCKED_HATCH}
                strokeWidth={1}
              />
            </pattern>
          </defs>

          <g transform={`translate(${view.x} ${view.y}) scale(${view.zoom})`}>
            {cells.map(({ q, r }) => {
              const w = hexToWorld(q, r)
              const data = tiles[tileKey(q, r)]
              return (
                <HexCell
                  key={`${q},${r}`}
                  cx={w.x}
                  cy={w.y}
                  data={data}
                  showLabel={showLabels}
                />
              )
            })}

            {selectedTilesArray.map((tile) => {
              const w = hexToWorld(tile.q, tile.r)
              return (
                <use
                  key={`selection-${tile.q},${tile.r}`}
                  href="#hex"
                  transform={`translate(${w.x} ${w.y})`}
                  fill="rgba(15,23,42,0.2)"
                  stroke="#0f172a"
                  strokeWidth={3}
                  vectorEffect="non-scaling-stroke"
                  style={{ pointerEvents: "none" }}
                />
              )
            })}

            {moveMode && Object.entries(movingTiles).map(([key, tileData]) => {
              const [q, r] = key.split(",").map(Number)
              const w = hexToWorld(q, r)
              const fill = tileData.blocked
                ? "url(#blocked-hatch)"
                : tileData.color
              return (
                <g
                  key={`moving-${q},${r}`}
                  transform={`translate(${w.x} ${w.y})`}
                  style={{ pointerEvents: "none", opacity: 0.5 }}
                >
                  <use
                    href="#hex"
                    fill={fill}
                    stroke={HEX_BORDER}
                    strokeWidth={1}
                    vectorEffect="non-scaling-stroke"
                  />
                  {showLabels && tileData.label && !tileData.blocked ? (
                    <text
                      x={0}
                      y={0}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={HEX_SIZE * 0.62}
                      fontWeight={700}
                      fill={readableTextColor(tileData.color)}
                      style={{ pointerEvents: "none", userSelect: "none" }}
                    >
                      {tileData.label}
                    </text>
                  ) : null}
                </g>
              )
            })}
          </g>
        </svg>

        {/* Top-right: coordinate readout + jump */}
        <div className="absolute right-4 top-4 flex items-center gap-2">
          <div className="rounded-lg bg-foreground px-4 py-2 font-mono text-sm font-semibold text-background shadow-md">
            X: {centerHex.q} Y: {centerHex.r}
          </div>
          <form onSubmit={handleJump}>
            <Input
              value={jumpValue}
              onChange={(e) => setJumpValue(e.target.value)}
              placeholder="Jump to Coords (X,Y)"
              aria-label="Jump to coordinates"
              className="w-44 bg-background/90 shadow-md backdrop-blur"
            />
          </form>
        </div>

        {/* Bottom-right: mini-map */}
        <div className="absolute bottom-4 right-4">
          <MiniMap
            view={view}
            width={size.w}
            height={size.h}
            tiles={tiles}
            onJumpWorld={centerOnWorld}
          />
        </div>

        {/* Bottom-left: contextual hint */}
        <div className="pointer-events-none absolute bottom-4 left-4 rounded-md bg-background/85 px-3 py-1.5 font-mono text-xs text-muted-foreground shadow-sm ring-1 ring-foreground/10 backdrop-blur">
          {selectedLabel || "drag to pan · scroll to zoom"}
        </div>
      </div>
    </div>
  )
}

