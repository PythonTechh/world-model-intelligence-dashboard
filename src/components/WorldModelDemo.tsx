"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const COLS = 14;
const ROWS = 9;

const WATER = new Set([
  "3,1", "4,2", "4,3", "9,2", "10,3", "10,4", "9,4", "2,6", "3,7", "11,6", "12,7", "6,6",
]);

const key = (col: number, row: number) => `${col},${row}`;

interface Step {
  col: number;
  row: number;
  t: number;
}

function bfsPath(from: { col: number; row: number }, to: { col: number; row: number }) {
  if (from.col === to.col && from.row === to.row) return [];
  const startKey = key(from.col, from.row);
  const targetKey = key(to.col, to.row);
  if (WATER.has(targetKey) || WATER.has(startKey)) return [];
  const prev = new Map<string, string | null>([[startKey, null]]);
  const queue: { col: number; row: number }[] = [from];
  while (queue.length) {
    const cur = queue.shift()!;
    if (key(cur.col, cur.row) === targetKey) break;
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nc = cur.col + dc;
      const nr = cur.row + dr;
      if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
      const k = key(nc, nr);
      if (WATER.has(k) || prev.has(k)) continue;
      prev.set(k, key(cur.col, cur.row));
      queue.push({ col: nc, row: nr });
    }
  }
  if (!prev.has(targetKey)) return [];
  const path: { col: number; row: number }[] = [];
  let cur: string | null = targetKey;
  while (cur && cur !== startKey) {
    const [c, r] = cur.split(",").map(Number);
    path.unshift({ col: c, row: r });
    cur = prev.get(cur) ?? null;
  }
  return path;
}

export default function WorldModelDemo() {
  const [agent, setAgent] = useState({ col: 2, row: 4 });
  const [plan, setPlan] = useState<{ col: number; row: number }[]>([]);
  const [step, setStep] = useState(0);
  const [trail, setTrail] = useState<Step[]>([]);
  const [target, setTarget] = useState<{ col: number; row: number } | null>(null);
  const moving = useRef(false);

  useEffect(() => {
    if (!plan.length) return;
    const timer = setInterval(() => {
      setPlan((remaining) => {
        if (!remaining.length) return remaining;
        const [next, ...rest] = remaining;
        setAgent(next);
        setStep((t) => t + 1);
        setTrail((prev) => [...prev.slice(-14), { col: next.col, row: next.row, t: Date.now() }]);
        if (!rest.length) {
          moving.current = false;
          setTarget(null);
        }
        return rest;
      });
    }, 160);
    return () => clearInterval(timer);
  }, [plan]);

  const handleTileClick = useCallback(
    (col: number, row: number) => {
      if (moving.current || WATER.has(key(col, row))) return;
      const path = bfsPath(agent, { col, row });
      if (!path.length) return;
      moving.current = true;
      setTarget({ col, row });
      setPlan(path);
    },
    [agent],
  );

  const tiles = useMemo(() => {
    const list: { col: number; row: number; water: boolean }[] = [];
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        list.push({ col, row, water: WATER.has(key(col, row)) });
      }
    }
    return list;
  }, []);

  const plannedSet = useMemo(() => new Set(plan.map((p) => key(p.col, p.row))), [plan]);
  const trailByKey = useMemo(() => {
    const map = new Map<string, number>();
    trail.forEach((s, i) => map.set(key(s.col, s.row), i + 1));
    return map;
  }, [trail]);

  return (
    <div className="rounded-xl border border-white/5 bg-zinc-900/30 p-3">
      <div className="relative">
        <div
          className="grid gap-[3px]"
          style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}
          role="group"
          aria-label="Interactive world model demo — click a tile to send the agent; the predicted rollout animates step by step"
        >
          {tiles.map(({ col, row, water }) => {
            const k = key(col, row);
            const isTarget = target && target.col === col && target.row === row;
            const planned = plannedSet.has(k);
            const trailIdx = trailByKey.get(k);
            return (
              <button
                key={k}
                type="button"
                onClick={() => handleTileClick(col, row)}
                aria-label={`Tile ${col + 1},${row + 1}${water ? " (water — impassable)" : ""}`}
                className={`aspect-square rounded-[4px] border transition-colors duration-200 wm-tile ${
                  water
                    ? "wm-water border-sky-500/20 bg-sky-500/10"
                    : isTarget
                      ? "wm-target border-white/30 bg-white/10"
                      : planned
                        ? "wm-planned border-indigo-400/40 bg-indigo-500/15"
                        : "wm-tile border-white/5 bg-white/[0.03] hover:bg-white/10"
                }`}
              >
                {water && <span className="block h-1 w-1 rounded-full bg-sky-400/60 mx-auto" />}
                {trailIdx != null && (
                  <span
                    className="mx-auto block h-1.5 w-1.5 rounded-full bg-indigo-400 wm-trail"
                    style={{ opacity: 0.15 + 0.6 * (trailIdx / (trail.length || 1)) }}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* agent */}
        <span
          aria-hidden
          className="pointer-events-none absolute h-[calc(8%-6px)] w-[calc(7.15%-6px)] rounded-md border border-indigo-400 bg-indigo-500/40 wm-agent shadow-[0_0_14px_rgba(99,102,241,0.45)] transition-all duration-150 ease-linear"
          style={{
            left: `${((agent.col + 0.5) / COLS) * 100}%`,
            top: `${((agent.row + 0.5) / ROWS) * 100}%`,
            transform: "translate(-50%, -50%)",
          }}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
        <span>
          Click any tile — the predicted rollout animates step by step. Blue tiles are "water": the
          model's dynamics know the agent can't cross them.
        </span>
        <span className="tabular-nums text-zinc-400">
          t = {step}
        </span>
      </div>
    </div>
  );
}
