import { useMemo, useRef, useState } from "react";
import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationLinkDatum, type SimulationNodeDatum } from "d3-force";

export type GraphNode = {
  id: string;
  label: string;
  /** Drives the node's size (uses, mentions). */
  value: number;
  color: string;
  shape?: "circle" | "square" | "diamond";
  /** Shown under the label in the tooltip. */
  detail?: string;
};
export type GraphLink = { source: string; target: string; weight: number };

type SimNode = GraphNode & SimulationNodeDatum & { r: number };
type SimLink = SimulationLinkDatum<SimNode> & { weight: number };

const W = 900, H = 640;

/**
 * A network laid out once with a force simulation (run to rest before drawing, so it doesn't jiggle),
 * drawn as SVG. Hovering a node lights up its neighbors; selecting one calls onSelect.
 */
export default function ForceGraph({
  nodes,
  links,
  selected,
  onSelect,
  label,
  labelCount = 30,
}: {
  nodes: GraphNode[];
  links: GraphLink[];
  selected?: string | null;
  onSelect?: (id: string) => void;
  label: string;
  /** How many of the largest nodes always show their name. */
  labelCount?: number;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ x: number; y: number; node: SimNode } | null>(null);

  const layout = useMemo(() => {
    const max = Math.max(1, ...nodes.map((n) => n.value));
    const sim: SimNode[] = nodes.map((n) => ({ ...n, r: 5 + 17 * Math.sqrt(n.value / max) }));
    const byId = new Map(sim.map((n) => [n.id, n]));
    const maxW = Math.max(1, ...links.map((l) => l.weight));
    const simLinks: SimLink[] = links.filter((l) => byId.has(l.source) && byId.has(l.target)).map((l) => ({ source: l.source, target: l.target, weight: l.weight }));
    const s = forceSimulation(sim)
      .force("link", forceLink<SimNode, SimLink>(simLinks).id((d) => d.id).distance((l) => 60 + 60 * (1 - l.weight / maxW)).strength((l) => 0.2 + 0.6 * (l.weight / maxW)))
      .force("charge", forceManyBody().strength(-180))
      .force("collide", forceCollide<SimNode>().radius((d) => d.r + 4))
      .force("x", forceX(W / 2).strength(0.04))
      .force("y", forceY(H / 2).strength(0.06))
      .force("center", forceCenter(W / 2, H / 2))
      .stop();
    for (let i = 0; i < 320; i++) s.tick();
    // Fit everything into the view.
    const xs = sim.map((n) => n.x!), ys = sim.map((n) => n.y!);
    const pad = 40;
    const minX = Math.min(...xs) - pad, maxX = Math.max(...xs) + pad, minY = Math.min(...ys) - pad, maxY = Math.max(...ys) + pad;
    const neighbors = new Map<string, Set<string>>();
    for (const l of simLinks) {
      const a = (l.source as SimNode).id, b = (l.target as SimNode).id;
      if (!neighbors.has(a)) neighbors.set(a, new Set());
      if (!neighbors.has(b)) neighbors.set(b, new Set());
      neighbors.get(a)!.add(b);
      neighbors.get(b)!.add(a);
    }
    const labeled = new Set([...sim].sort((a, b) => b.value - a.value).slice(0, labelCount).map((n) => n.id));
    // Never zoom in past life size, so a small web keeps readable labels.
    const vw = Math.max(maxX - minX, 720), vh = Math.max(maxY - minY, 480);
    const vx = (minX + maxX) / 2 - vw / 2, vy = (minY + maxY) / 2 - vh / 2;
    return { sim, simLinks, maxW, viewBox: `${vx} ${vy} ${vw} ${vh}`, neighbors, labeled, ids: new Set(sim.map((n) => n.id)) };
  }, [nodes, links, labelCount]);

  // A selection that isn't drawn (filtered out) must not dim everything else.
  const focus = hover ?? (selected && layout.ids.has(selected) ? selected : null);
  const near = focus ? layout.neighbors.get(focus) : null;
  const dim = (id: string) => focus !== null && id !== focus && !near?.has(id);

  if (!nodes.length) return <p className="rounded-2xl border border-stone-200 p-8 text-center text-stone-500 dark:border-stone-800">Nothing to draw here.</p>;

  return (
    <div ref={wrap} className="relative">
      <svg viewBox={layout.viewBox} role="img" aria-label={label} className="h-auto w-full rounded-2xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900" style={{ maxHeight: "75vh" }}>
        <g>
          {layout.simLinks.map((l, i) => {
            const a = l.source as SimNode, b = l.target as SimNode;
            const lit = focus !== null && (a.id === focus || b.id === focus);
            return (
              <line
                key={i}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={lit ? "var(--color-amber-600)" : "var(--color-stone-400)"}
                strokeOpacity={focus === null ? 0.35 : lit ? 0.9 : 0.08}
                strokeWidth={0.75 + 3 * (l.weight / layout.maxW)}
              />
            );
          })}
        </g>
        <g>
          {layout.sim.map((n) => {
            const faded = dim(n.id);
            const showLabel = layout.labeled.has(n.id) || n.id === focus || near?.has(n.id);
            const common = {
              fill: n.color,
              stroke: n.id === selected ? "var(--color-stone-900)" : "var(--chart-surface, white)",
              strokeWidth: n.id === selected ? 3 : 2,
            };
            return (
              <g
                key={n.id}
                transform={`translate(${n.x},${n.y})`}
                opacity={faded ? 0.18 : 1}
                className="cursor-pointer"
                tabIndex={0}
                role="button"
                aria-label={`${n.label}${n.detail ? `, ${n.detail}` : ""}`}
                onMouseEnter={(e) => {
                  setHover(n.id);
                  const box = wrap.current!.getBoundingClientRect();
                  setTip({ x: e.clientX - box.left, y: e.clientY - box.top, node: n });
                }}
                onMouseLeave={() => {
                  setHover(null);
                  setTip(null);
                }}
                onFocus={() => setHover(n.id)}
                onBlur={() => setHover(null)}
                onClick={() => onSelect?.(n.id)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect?.(n.id))}
              >
                <circle r={n.r + 8} fill="transparent" />
                {n.shape === "square" ? (
                  <rect x={-n.r * 0.88} y={-n.r * 0.88} width={n.r * 1.76} height={n.r * 1.76} rx={3} {...common} />
                ) : n.shape === "diamond" ? (
                  <rect x={-n.r * 0.8} y={-n.r * 0.8} width={n.r * 1.6} height={n.r * 1.6} rx={2} transform="rotate(45)" {...common} />
                ) : (
                  <circle r={n.r} {...common} />
                )}
                {showLabel && (
                  <text
                    y={n.r + 13}
                    textAnchor="middle"
                    className="pointer-events-none select-none fill-stone-800 font-sans text-[12px] font-semibold dark:fill-stone-100"
                    style={{ paintOrder: "stroke", stroke: "var(--chart-surface, white)", strokeWidth: 3.5, strokeLinejoin: "round" }}
                  >
                    {n.label}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      </svg>
      {tip && (
        <div
          className="pointer-events-none absolute z-10 max-w-60 rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm shadow-lg dark:border-stone-700 dark:bg-stone-900"
          style={{ left: Math.min(tip.x + 14, (wrap.current?.clientWidth ?? 0) - 200), top: tip.y + 14 }}
        >
          <div className="font-semibold">{tip.node.label}</div>
          {tip.node.detail && <div className="text-xs text-stone-500">{tip.node.detail}</div>}
        </div>
      )}
    </div>
  );
}
