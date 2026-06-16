"use client"

import * as React from "react"
import {
  Ban,
  Download,
  Eraser,
  Hand,
  Maximize,
  Move,
  MousePointer2,
  Paintbrush,
  Save,
  Shapes,
  Trash2,
  ZoomIn,
  ZoomOut,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Separator } from "@/components/ui/separator"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/ui/toggle-group"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"
import { ALLIANCE_COLORS, readableTextColor, type Axial } from "@/lib/hex"
import { TEMPLATES } from "@/lib/templates"

export type Tool = "select" | "paint" | "hand" | "erase" | "move"

export type Brush = {
  color: string
  label: string
  blocked: boolean
}

type SidebarProps = {
  tool: Tool
  onToolChange: (tool: Tool) => void
  brush: Brush
  onBrushChange: (next: Brush) => void
  selected: Axial | null
  selectedCount: number
  activeTemplateId: string | null
  onTemplateChange: (id: string) => void
  onClearTile: () => void
  onZoomIn: () => void
  onZoomOut: () => void
  onResetView: () => void
  onSave: () => void
  onExport: () => void
  onClearAll: () => void
  zoomPct: number
}

const SECTION_TITLE = "text-xs font-semibold uppercase tracking-wide text-muted-foreground"

export function PlannerSidebar({
  tool,
  onToolChange,
  brush,
  onBrushChange,
  selected,
  selectedCount,
  activeTemplateId,
  onTemplateChange,
  onClearTile,
  onZoomIn,
  onZoomOut,
  onResetView,
  onSave,
  onExport,
  onClearAll,
  zoomPct,
}: SidebarProps) {
  return (
    <aside className="flex h-full w-72 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
      <header className="flex items-center gap-2 px-4 py-3.5">
        <Shapes className="size-5 text-primary" />
        <div className="leading-tight">
          <h1 className="text-sm font-semibold">SHIFT Alliance Map Planner</h1>
          <p className="text-xs text-muted-foreground">#579 Onyankopo Rocks!!!</p>
        </div>
      </header>
      <Separator />

      <ScrollArea className="flex-1">
        <div className="flex flex-col gap-5 p-4">
          {/* Active tool */}
          <section className="flex flex-col gap-2">
            <p className={SECTION_TITLE}>Active Tool</p>
            <div className="grid grid-cols-3 gap-0 border border-input rounded-md overflow-hidden">
              <button
                type="button"
                onClick={() => onToolChange("select")}
                className={cn(
                  "flex flex-col items-center gap-1 px-2 py-2 text-xs font-medium transition-colors",
                  tool === "select"
                    ? "bg-primary text-primary-foreground"
                    : "hover:bg-accent"
                )}
                aria-label="Select tool"
              >
                <MousePointer2 className="size-4" />
                <span className="text-xs">Select</span>
              </button>
              <button
                type="button"
                onClick={() => onToolChange("paint")}
                className={cn(
                  "flex flex-col items-center gap-1 px-2 py-2 text-xs font-medium transition-colors border-l border-r border-input",
                  tool === "paint"
                    ? "bg-primary text-primary-foreground"
                    : "hover:bg-accent"
                )}
                aria-label="Paint tool"
              >
                <Paintbrush className="size-4" />
                <span className="text-xs">Paint</span>
              </button>
              <button
                type="button"
                onClick={() => onToolChange("erase")}
                className={cn(
                  "flex flex-col items-center gap-1 px-2 py-2 text-xs font-medium transition-colors",
                  tool === "erase"
                    ? "bg-primary text-primary-foreground"
                    : "hover:bg-accent"
                )}
                aria-label="Erase tool"
              >
                <Eraser className="size-4" />
                <span className="text-xs">Erase</span>
              </button>
              <button
                type="button"
                onClick={() => onToolChange("hand")}
                className={cn(
                  "flex flex-col items-center gap-1 px-2 py-2 text-xs font-medium transition-colors col-span-1",
                  tool === "hand"
                    ? "bg-primary text-primary-foreground"
                    : "hover:bg-accent"
                )}
                aria-label="Hand tool"
              >
                <Hand className="size-4" />
                <span className="text-xs">Hand</span>
              </button>
              <button
                type="button"
                onClick={() => onToolChange("move")}
                className={cn(
                  "flex flex-col items-center gap-1 px-2 py-2 text-xs font-medium transition-colors border-l border-input col-span-2",
                  tool === "move"
                    ? "bg-primary text-primary-foreground"
                    : "hover:bg-accent"
                )}
                aria-label="Move tool"
              >
                <Move className="size-4" />
                <span className="text-xs">Move</span>
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              {tool === "select"
                ? "Click a tile to edit its color and label."
                : tool === "paint"
                  ? "Click a tile to paint it with the active brush."
                  : tool === "erase"
                    ? "Click or drag to erase tiles back to white. Erasing a stamp removes the whole template."
                    : tool === "move"
                      ? "Select tiles first. Drag to move. Dropped tiles replace tiles underneath. Stamps move as groups."
                      : "Drag to move the map."}
            </p>
          </section>

          <Separator />

          {/* Palette */}
          <section className="flex flex-col gap-2">
            <p className={SECTION_TITLE}>Palette</p>
            <div className="grid grid-cols-2 gap-2">
              {ALLIANCE_COLORS.map((c) => {
                const active = brush.color === c.value && !brush.blocked
                return (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() =>
                      onBrushChange({ ...brush, color: c.value, blocked: false })
                    }
                    aria-pressed={active}
                    className={cn(
                      "flex h-9 items-center justify-center rounded-md px-2 text-xs font-semibold outline-none ring-offset-sidebar transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                      active
                        ? "ring-2 ring-foreground"
                        : "ring-1 ring-foreground/10 hover:brightness-110",
                    )}
                    style={{
                      backgroundColor: c.value,
                      color: readableTextColor(c.value),
                    }}
                  >
                    {c.name}
                  </button>
                )
              })}
            </div>
          </section>

          <Separator />

          {/* Building templates */}
          <section className="flex flex-col gap-2">
            <p className={SECTION_TITLE}>Building Templates</p>
            <p className="text-xs text-muted-foreground">
              {activeTemplateId
                ? "Switch to Paint and click a tile to stamp the selected template."
                : "Choose a template to enable stamping while Paint is active."}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {TEMPLATES.map((tpl) => {
                const Icon = tpl.icon
                const active = activeTemplateId === tpl.id
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    title={`${tpl.name} — ${tpl.description}`}
                    onClick={() => onTemplateChange(tpl.id)}
                    aria-pressed={active}
                    className={cn(
                      "flex aspect-square flex-col items-center justify-center gap-1 rounded-md border text-[10px] outline-none transition focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "border-primary bg-primary/15 text-foreground"
                        : "border-border bg-muted/40 text-muted-foreground hover:bg-muted",
                    )}
                  >
                    <Icon className="size-5" />
                    <span className="max-w-full truncate px-1">{tpl.name}</span>
                  </button>
                )
              })}
            </div>
          </section>

          <Separator />

          {/* Tile editor */}
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <p className={SECTION_TITLE}>
                {tool === "paint" ? "Active Brush" : "Tile Editor"}
              </p>
              <span className="font-mono text-xs text-muted-foreground">
                {selectedCount === 0
                  ? "—"
                  : selectedCount === 1
                    ? `${selected?.q}, ${selected?.r}`
                    : `${selectedCount} tiles`} 
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="active-label">Label</Label>
              <Input
                id="active-label"
                value={brush.label}
                maxLength={4}
                autoComplete="off"
                placeholder="4 char max"
                disabled={brush.blocked}
                onChange={(e) =>
                  onBrushChange({
                    ...brush,
                    label: e.target.value.toUpperCase().slice(0, 4),
                  })
                }
              />
            </div>

            <div className="flex items-center justify-between rounded-md border border-border bg-muted/40 px-3 py-2">
              <Label htmlFor="blocked" className="flex items-center gap-2 text-sm">
                <Ban className="size-4 text-muted-foreground" />
                Blocked terrain
              </Label>
              <Switch
                id="blocked"
                checked={brush.blocked}
                onCheckedChange={(checked) =>
                  onBrushChange({ ...brush, blocked: checked })
                }
              />
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={onClearTile}
              disabled={!selected}
            >
              <Eraser data-icon="inline-start" />
              Clean Tile
            </Button>
          </section>

          <Separator />

          {/* View controls */}
          <section className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <p className={SECTION_TITLE}>View</p>
              <span className="font-mono text-xs text-muted-foreground">
                {zoomPct}%
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" size="sm" onClick={onZoomIn}>
                <ZoomIn data-icon="inline-start" />
                Zoom In
              </Button>
              <Button variant="secondary" size="sm" onClick={onZoomOut}>
                <ZoomOut data-icon="inline-start" />
                Zoom Out
              </Button>
            </div>
            <Button variant="secondary" size="sm" onClick={onResetView}>
              <Maximize data-icon="inline-start" />
              Reset View
            </Button>
          </section>

          <Separator />

          {/* Map actions */}
          <section className="flex flex-col gap-2">
            <p className={SECTION_TITLE}>Map</p>
            <Button variant="default" size="sm" onClick={onSave}>
              <Save data-icon="inline-start" />
              Save Map
            </Button>
            <Button variant="secondary" size="sm" onClick={onExport}>
              <Download data-icon="inline-start" />
              Export to PNG
            </Button>
            <Button variant="ghost" size="sm" onClick={onClearAll}>
              <Trash2 data-icon="inline-start" />
              Clear Map
            </Button>
          </section>
        </div>
      </ScrollArea>
    </aside>
  )
}
