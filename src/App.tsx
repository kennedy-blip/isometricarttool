import { useMemo, useState } from "react";

const GRID_SIZE = 12;
const MAX_LAYERS = 8;
const TILE_W = 44;
const TILE_H = 22;
const BLOCK_HEIGHT = 24;
const SVG_WIDTH = 980;
const SVG_HEIGHT = 680;
const ORIGIN_X = SVG_WIDTH / 2;
const ORIGIN_Y = 146;

type Rotation = 0 | 1 | 2 | 3;
type ToolMode = "place" | "erase";
type BlockMap = Record<string, string>;

function keyFor(x: number, y: number, z: number) {
  return `${x},${y},${z}`;
}

function parseKey(key: string) {
  const [x, y, z] = key.split(",").map(Number);
  return { x, y, z };
}

function rotateXY(x: number, y: number, rotation: Rotation) {
  switch (rotation) {
    case 1:
      return { x: y, y: GRID_SIZE - 1 - x };
    case 2:
      return { x: GRID_SIZE - 1 - x, y: GRID_SIZE - 1 - y };
    case 3:
      return { x: GRID_SIZE - 1 - y, y: x };
    default:
      return { x, y };
  }
}

function projectIso(x: number, y: number, z: number, rotation: Rotation) {
  const rotated = rotateXY(x, y, rotation);
  const sx = ORIGIN_X + (rotated.x - rotated.y) * (TILE_W / 2);
  const sy = ORIGIN_Y + (rotated.x + rotated.y) * (TILE_H / 2) - z * BLOCK_HEIGHT;
  return { sx, sy, rx: rotated.x, ry: rotated.y };
}

function shade(hex: string, amount: number) {
  const sanitized = hex.replace("#", "");
  const n = Number.parseInt(sanitized, 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amount));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amount));
  const b = Math.max(0, Math.min(255, (n & 0xff) + amount));
  return `#${[r, g, b]
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`;
}

function makeSample(): BlockMap {
  const sample: BlockMap = {};

  for (let x = 2; x < 10; x += 1) {
    for (let y = 2; y < 10; y += 1) {
      sample[keyFor(x, y, 0)] = "#6b8f43";
    }
  }

  for (let x = 4; x < 8; x += 1) {
    for (let y = 4; y < 8; y += 1) {
      sample[keyFor(x, y, 1)] = "#b9895b";
    }
  }

  sample[keyFor(5, 5, 2)] = "#d7c1a0";
  sample[keyFor(6, 5, 2)] = "#d7c1a0";
  sample[keyFor(5, 6, 2)] = "#d7c1a0";
  sample[keyFor(6, 6, 2)] = "#d7c1a0";
  sample[keyFor(5, 5, 3)] = "#6d4f37";
  sample[keyFor(6, 5, 3)] = "#6d4f37";
  sample[keyFor(5, 6, 3)] = "#6d4f37";
  sample[keyFor(6, 6, 3)] = "#6d4f37";

  sample[keyFor(8, 3, 1)] = "#7c5d34";
  sample[keyFor(8, 3, 2)] = "#7c5d34";
  sample[keyFor(8, 3, 3)] = "#7c5d34";
  sample[keyFor(7, 3, 3)] = "#2f6e3b";
  sample[keyFor(9, 3, 3)] = "#2f6e3b";
  sample[keyFor(8, 2, 3)] = "#2f6e3b";
  sample[keyFor(8, 4, 3)] = "#2f6e3b";
  sample[keyFor(8, 3, 4)] = "#2f6e3b";

  for (let i = 0; i < 4; i += 1) {
    sample[keyFor(2 + i, 9, i)] = "#3e6ea7";
  }

  return sample;
}

export function App() {
  const [blocks, setBlocks] = useState<BlockMap>(() => makeSample());
  const [selectedLayer, setSelectedLayer] = useState(1);
  const [selectedColor, setSelectedColor] = useState("#ea6f2d");
  const [selectedCell, setSelectedCell] = useState({ x: 5, y: 5 });
  const [rotation, setRotation] = useState<Rotation>(0);
  const [tool, setTool] = useState<ToolMode>("place");

  const cells = useMemo(() => {
    const result: {
      x: number;
      y: number;
      path: string;
      center: { x: number; y: number };
    }[] = [];

    for (let x = 0; x < GRID_SIZE; x += 1) {
      for (let y = 0; y < GRID_SIZE; y += 1) {
        const p = projectIso(x, y, selectedLayer, rotation);
        const top = `${p.sx},${p.sy}`;
        const right = `${p.sx + TILE_W / 2},${p.sy + TILE_H / 2}`;
        const bottom = `${p.sx},${p.sy + TILE_H}`;
        const left = `${p.sx - TILE_W / 2},${p.sy + TILE_H / 2}`;
        result.push({
          x,
          y,
          path: `${top} ${right} ${bottom} ${left}`,
          center: { x: p.sx, y: p.sy + TILE_H / 2 },
        });
      }
    }

    return result.sort((a, b) => a.center.y - b.center.y);
  }, [rotation, selectedLayer]);

  const renderedBlocks = useMemo(() => {
    return Object.entries(blocks)
      .map(([key, color]) => {
        const { x, y, z } = parseKey(key);
        const p = projectIso(x, y, z, rotation);
        return { x, y, z, color, ...p };
      })
      .sort((a, b) => {
        const da = a.rx + a.ry + a.z * 0.2;
        const db = b.rx + b.ry + b.z * 0.2;
        if (da !== db) {
          return da - db;
        }
        return a.z - b.z;
      });
  }, [blocks, rotation]);

  const selectedProjection = projectIso(selectedCell.x, selectedCell.y, selectedLayer, rotation);
  const selectedKey = keyFor(selectedCell.x, selectedCell.y, selectedLayer);
  const activeColor = blocks[selectedKey] ?? selectedColor;

  const applyTool = (x: number, y: number) => {
    setSelectedCell({ x, y });
    setBlocks((previous) => {
      const key = keyFor(x, y, selectedLayer);
      const next = { ...previous };
      if (tool === "erase") {
        delete next[key];
      } else {
        next[key] = selectedColor;
      }
      return next;
    });
  };

  const palette = ["#ea6f2d", "#f3bc51", "#7cb342", "#3e6ea7", "#8b5fbf", "#f6f2de", "#7c5d34", "#111827"];

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_20%_10%,#ffe8c7_0%,#ffe8c700_35%),radial-gradient(circle_at_80%_20%,#c4e8f8_0%,#c4e8f800_30%),linear-gradient(180deg,#fff7e8_0%,#f4efe3_60%,#ebe3d2_100%)] px-4 py-6 text-stone-800 md:px-8">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 lg:flex-row">
        <aside className="w-full rounded-3xl border border-stone-300/80 bg-[#fff9ec]/85 p-5 shadow-[0_18px_45px_-28px_rgba(50,35,15,.65)] backdrop-blur md:p-6 lg:w-[335px]">
          <p className="text-xs font-semibold uppercase tracking-[0.26em] text-amber-700">Voxel Workshop</p>
          <h1 className="mt-2 font-[Bungee,cursive] text-3xl leading-tight text-stone-900">Isometric Pixel Builder</h1>
          <p className="mt-2 text-sm text-stone-600">Place and sculpt voxel-style blocks by layer. Rotate the scene to build from every angle.</p>

          <div className="mt-5 space-y-4 rounded-2xl border border-stone-300 bg-white/80 p-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-stone-500">Tool</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  onClick={() => setTool("place")}
                  className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${tool === "place" ? "bg-emerald-500 text-white" : "bg-stone-100 text-stone-700 hover:bg-stone-200"}`}
                >
                  Place
                </button>
                <button
                  onClick={() => setTool("erase")}
                  className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${tool === "erase" ? "bg-rose-500 text-white" : "bg-stone-100 text-stone-700 hover:bg-stone-200"}`}
                >
                  Erase
                </button>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-stone-500">Layer Depth</p>
                <span className="rounded-lg bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-800">Z {selectedLayer}</span>
              </div>
              <input
                className="mt-2 w-full accent-amber-500"
                type="range"
                min={0}
                max={MAX_LAYERS - 1}
                value={selectedLayer}
                onChange={(event) => setSelectedLayer(Number(event.target.value))}
              />
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-stone-500">Color Picker</p>
              <div className="mt-2 flex items-center gap-3">
                <input
                  type="color"
                  value={selectedColor}
                  onChange={(event) => setSelectedColor(event.target.value)}
                  className="h-10 w-14 cursor-pointer rounded border border-stone-300 bg-white"
                />
                <div className="flex flex-wrap gap-2">
                  {palette.map((color) => (
                    <button
                      key={color}
                      onClick={() => setSelectedColor(color)}
                      className={`h-6 w-6 rounded-md border-2 ${selectedColor === color ? "border-stone-900" : "border-white"}`}
                      style={{ background: color }}
                      aria-label={`Use ${color}`}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-stone-500">View Rotation</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  onClick={() => setRotation((prev) => ((prev + 3) % 4) as Rotation)}
                  className="rounded-xl bg-sky-100 px-3 py-2 text-sm font-semibold text-sky-800 transition hover:bg-sky-200"
                >
                  Rotate Left
                </button>
                <button
                  onClick={() => setRotation((prev) => ((prev + 1) % 4) as Rotation)}
                  className="rounded-xl bg-sky-100 px-3 py-2 text-sm font-semibold text-sky-800 transition hover:bg-sky-200"
                >
                  Rotate Right
                </button>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              onClick={() => setBlocks(makeSample())}
              className="rounded-xl bg-stone-800 px-3 py-2 text-sm font-semibold text-stone-50 transition hover:bg-stone-700"
            >
              Restore Sample
            </button>
            <button
              onClick={() => setBlocks({})}
              className="rounded-xl bg-stone-200 px-3 py-2 text-sm font-semibold text-stone-700 transition hover:bg-stone-300"
            >
              Clear Scene
            </button>
          </div>

          <div className="mt-4 rounded-xl border border-stone-300 bg-white/75 p-3 text-xs text-stone-600">
            <p>
              <span className="font-semibold text-stone-900">{Object.keys(blocks).length}</span> placed blocks
            </p>
            <p className="mt-1">Selected tile: ({selectedCell.x}, {selectedCell.y}, {selectedLayer})</p>
            <p className="mt-1">Preview color: <span className="font-semibold" style={{ color: activeColor }}>{activeColor}</span></p>
          </div>
        </aside>

        <main className="relative flex-1 overflow-hidden rounded-3xl border border-stone-300/80 bg-[#f9f3e5]/80 shadow-[0_20px_55px_-26px_rgba(52,36,13,.7)]">
          <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between border-b border-stone-300/80 bg-[#fff7e7]/95 px-4 py-3 backdrop-blur">
            <p className="font-[Space_Grotesk,sans-serif] text-sm font-semibold tracking-wide text-stone-700">Click any tile at the active layer to paint voxels.</p>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-stone-500">rotation {rotation * 90}deg</p>
          </div>

          <svg viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`} className="h-[72vh] min-h-[460px] w-full pt-10">
            <defs>
              <pattern id="dot-grid" width="16" height="16" patternUnits="userSpaceOnUse">
                <circle cx="1.5" cy="1.5" r="1" fill="#cdbf9f" opacity="0.35" />
              </pattern>
            </defs>
            <rect width={SVG_WIDTH} height={SVG_HEIGHT} fill="url(#dot-grid)" />

            {cells.map((cell) => (
              <polygon
                key={`cell-${cell.x}-${cell.y}`}
                points={cell.path}
                fill={cell.x === selectedCell.x && cell.y === selectedCell.y ? "#ffd28177" : "#fff9ec2f"}
                stroke={cell.x === selectedCell.x && cell.y === selectedCell.y ? "#ef8b1f" : "#ccbfa3"}
                strokeWidth={cell.x === selectedCell.x && cell.y === selectedCell.y ? 2 : 1}
                className="cursor-pointer transition-all duration-200"
                onClick={() => applyTool(cell.x, cell.y)}
              />
            ))}

            {renderedBlocks.map((block) => {
              const top = [
                `${block.sx},${block.sy}`,
                `${block.sx + TILE_W / 2},${block.sy + TILE_H / 2}`,
                `${block.sx},${block.sy + TILE_H}`,
                `${block.sx - TILE_W / 2},${block.sy + TILE_H / 2}`,
              ].join(" ");

              const left = [
                `${block.sx - TILE_W / 2},${block.sy + TILE_H / 2}`,
                `${block.sx},${block.sy + TILE_H}`,
                `${block.sx},${block.sy + TILE_H + BLOCK_HEIGHT}`,
                `${block.sx - TILE_W / 2},${block.sy + TILE_H / 2 + BLOCK_HEIGHT}`,
              ].join(" ");

              const right = [
                `${block.sx + TILE_W / 2},${block.sy + TILE_H / 2}`,
                `${block.sx},${block.sy + TILE_H}`,
                `${block.sx},${block.sy + TILE_H + BLOCK_HEIGHT}`,
                `${block.sx + TILE_W / 2},${block.sy + TILE_H / 2 + BLOCK_HEIGHT}`,
              ].join(" ");

              return (
                <g key={`${block.x}-${block.y}-${block.z}`} className="animate-rise-in">
                  <polygon points={left} fill={shade(block.color, -36)} stroke="#2d2419" strokeOpacity="0.35" strokeWidth={1} />
                  <polygon points={right} fill={shade(block.color, -16)} stroke="#2d2419" strokeOpacity="0.35" strokeWidth={1} />
                  <polygon points={top} fill={shade(block.color, 16)} stroke="#3e2b14" strokeOpacity="0.4" strokeWidth={1} />
                </g>
              );
            })}

            <polygon
              points={`${selectedProjection.sx},${selectedProjection.sy} ${selectedProjection.sx + TILE_W / 2},${selectedProjection.sy + TILE_H / 2} ${selectedProjection.sx},${selectedProjection.sy + TILE_H} ${selectedProjection.sx - TILE_W / 2},${selectedProjection.sy + TILE_H / 2}`}
              fill={shade(selectedColor, 25)}
              fillOpacity={tool === "place" ? 0.52 : 0}
              stroke={tool === "place" ? "#ffffff" : "#ff6b6b"}
              strokeDasharray="4 3"
              strokeOpacity={0.9}
              strokeWidth={1.5}
              pointerEvents="none"
            />
          </svg>
        </main>
      </div>
    </div>
  );
}
