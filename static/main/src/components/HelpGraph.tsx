import { useEffect, useMemo, useState } from 'react';
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationNodeDatum } from 'd3-force';
import type { Overview } from '../api';
import { firstName, initials, teamColor } from './ui';

type N = SimulationNodeDatum & { id: string; name: string; team?: string; given: number; received: number; r: number };
type L = { source: N; target: N; weight: number; crossTeam: boolean };

interface Size {
  W: number;
  H: number;
}

/** Deterministic force layout: teams pull towards their own anchor, so clusters read at a glance. */
function layout(o: Overview, { W, H }: Size): { nodes: N[]; links: L[]; anchors: { team: string; x: number; y: number }[] } {
  const k = W / 760;
  const teams = o.teams.length ? o.teams : ['—'];
  const anchors = teams.map((team, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / teams.length;
    return { team, x: W / 2 + Math.cos(a) * W * 0.31, y: H / 2 + Math.sin(a) * H * 0.3 };
  });
  const anchorOf = (t?: string) => anchors.find((a) => a.team === t) ?? { x: W / 2, y: H / 2 };
  const visible = o.graph.nodes.filter((n) => n.given + n.received > 0);
  const nodes: N[] = visible.map((n, i) => {
    const a = anchorOf(n.team);
    const jitter = ((i * 97) % 23) - 11; // deterministic spread
    return { ...n, r: (15 + Math.sqrt(n.given) * 6) * Math.max(0.85, k), x: a.x + jitter * 3, y: a.y + ((i * 53) % 19) - 9 };
  });
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const links: L[] = o.graph.edges
    .filter((e) => byId.has(e.from) && byId.has(e.to))
    .map((e) => ({ source: byId.get(e.from)!, target: byId.get(e.to)!, weight: e.weight, crossTeam: e.crossTeam }));
  const sim = forceSimulation(nodes)
    .force('charge', forceManyBody().strength(-420 * k))
    .force('link', forceLink<N, L>(links).distance((l) => (l.crossTeam ? 220 : 100) * k).strength((l) => (l.crossTeam ? 0.04 : 0.3)))
    .force('x', forceX<N>((d) => anchorOf(d.team).x).strength(0.22))
    .force('y', forceY<N>((d) => anchorOf(d.team).y).strength(0.22))
    .force('collide', forceCollide<N>((d) => d.r + 16))
    .stop();
  for (let i = 0; i < 320; i++) sim.tick();
  for (const n of nodes) {
    n.x = Math.max(n.r + 24, Math.min(W - n.r - 24, n.x ?? 0));
    n.y = Math.max(n.r + 18, Math.min(H - n.r - 30, n.y ?? 0));
  }
  // Team labels sit just above each cluster.
  const labels = anchors
    .map((a) => {
      const members = nodes.filter((n) => (n.team ?? '—') === a.team);
      if (!members.length) return { ...a, y: -100 };
      const x = members.reduce((s, n) => s + n.x!, 0) / members.length;
      const top = Math.min(...members.map((n) => n.y! - n.r));
      return { team: a.team, x: Math.max(60, Math.min(W - 60, x)), y: Math.max(16, top - 16) };
    })
    .filter((l) => l.y > 0);
  return { nodes, links, anchors: labels };
}

function edgePath(l: L): { d: string; len: number } {
  const sx = l.source.x!, sy = l.source.y!, tx = l.target.x!, ty = l.target.y!;
  const dx = tx - sx, dy = ty - sy;
  const dist = Math.hypot(dx, dy) || 1;
  // curve to the right of travel, so A→B and B→A don't overlap
  const mx = (sx + tx) / 2 - (dy / dist) * dist * 0.18;
  const my = (sy + ty) / 2 + (dx / dist) * dist * 0.18;
  // stop at the target's rim
  const ex = tx - ((tx - mx) / Math.hypot(tx - mx, ty - my)) * (l.target.r + 6);
  const ey = ty - ((ty - my) / Math.hypot(tx - mx, ty - my)) * (l.target.r + 6);
  return { d: `M${sx.toFixed(1)},${sy.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)}`, len: Math.round(dist * 1.25) };
}

function useNarrow(): boolean {
  const q = '(max-width: 720px)';
  const [narrow, setNarrow] = useState(() => globalThis.matchMedia?.(q).matches ?? false);
  useEffect(() => {
    const mq = globalThis.matchMedia?.(q);
    if (!mq) return;
    const on = () => setNarrow(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return narrow;
}

export function HelpGraph({ overview, selected, spotlight, onSelect }: { overview: Overview; selected?: string; spotlight?: string; onSelect: (id: string) => void }) {
  const narrow = useNarrow();
  const size: Size = narrow ? { W: 420, H: 560 } : { W: 760, H: 470 };
  const { W, H } = size;
  const { nodes, links, anchors } = useMemo(() => layout(overview, size), [overview, narrow]); // eslint-disable-line react-hooks/exhaustive-deps
  const [hover, setHover] = useState<string>();
  const focus = hover ?? selected;
  const linked = useMemo(() => {
    if (!focus) return undefined;
    const s = new Set([focus]);
    for (const l of links) if (l.source.id === focus || l.target.id === focus) s.add(l.source.id).add(l.target.id);
    return s;
  }, [focus, links]);

  const summary = `Help graph: ${nodes.length} people, ${links.length} helping relationships, ${links.filter((l) => l.crossTeam).length} across teams. Use the people list for details.`;
  return (
    <div className="u-graph-wrap">
      <svg className="u-graph" viewBox={`0 0 ${W} ${H}`} role="group" aria-label={summary}>
        <defs>
          <marker id="u-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
            <path d="M0,1 L9,5 L0,9 z" fill="var(--u-border-bold)" opacity="0.7" />
          </marker>
          <marker id="u-arrow-x" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
            <path d="M0,1 L9,5 L0,9 z" fill="var(--u-glow-strong)" />
          </marker>
          <filter id="u-glowf" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
        </defs>
        {anchors.map((a) => (
          <text key={a.team} x={a.x} y={a.y} textAnchor="middle" fontSize="11" fontWeight="700" letterSpacing="0.12em" fill={teamColor(a.team)} opacity="0.75" style={{ textTransform: 'uppercase' }}>
            {a.team}
          </text>
        ))}
        <g>
          {links.map((l, i) => {
            const { d, len } = edgePath(l);
            const on = linked && (l.source.id === focus || l.target.id === focus);
            const cls = `u-edge ${l.crossTeam ? 'cross' : ''} ${linked ? (on ? 'hi' : 'dim') : ''}`;
            return (
              <g key={`${l.source.id}-${l.target.id}`}>
                {l.crossTeam && on ? <path d={d} stroke="var(--u-glow)" strokeWidth={2 + l.weight * 1.4} fill="none" filter="url(#u-glowf)" opacity="0.6" /> : null}
                <path
                  className={cls}
                  d={d}
                  strokeWidth={1.4 + l.weight * 1.1}
                  markerEnd={`url(#${l.crossTeam ? 'u-arrow-x' : 'u-arrow'})`}
                  style={{ ['--len' as string]: len, animationDelay: `${0.35 + i * 0.04}s` } as React.CSSProperties}
                />
              </g>
            );
          })}
        </g>
        <g>
          {nodes.map((n, i) => {
            const cls = `u-node ${n.id === spotlight ? 'spot' : ''} ${n.id === selected ? 'sel' : ''} ${linked && !linked.has(n.id) ? 'dim' : ''}`;
            const label = `${firstName(n.name)}${n.given ? ` · ${n.given}` : ''}. ${n.name}${n.team ? `, ${n.team}` : ''}: helped ${n.given} ${n.given === 1 ? 'time' : 'times'}, was helped ${n.received} ${n.received === 1 ? 'time' : 'times'}`;
            return (
              <g
                key={n.id}
                className={cls}
                transform={`translate(${n.x!.toFixed(1)},${n.y!.toFixed(1)})`}
                role="button"
                tabIndex={0}
                aria-label={label}
                aria-pressed={n.id === selected}
                onMouseEnter={() => setHover(n.id)}
                onMouseLeave={() => setHover(undefined)}
                onFocus={() => setHover(n.id)}
                onBlur={() => setHover(undefined)}
                onClick={() => onSelect(n.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(n.id);
                  }
                }}
              >
                <g className="u-node-body" style={{ animationDelay: `${i * 0.05}s` }}>
                  <circle className="halo" r={n.r + 12} />
                  <circle className="core" r={n.r} fill={teamColor(n.team)} />
                  <text textAnchor="middle" y={n.r + 15}>
                    {firstName(n.name)}
                    {n.given ? ` · ${n.given}` : ''}
                  </text>
                </g>
              </g>
            );
          })}
        </g>
        {/* Initials sit in their own decorative layer so each node's accessible name matches its visible label. */}
        <g aria-hidden="true" pointerEvents="none">
          {nodes.map((n, i) => (
            <g key={n.id} className={`u-node ${linked && !linked.has(n.id) ? 'dim' : ''}`} transform={`translate(${n.x!.toFixed(1)},${n.y!.toFixed(1)})`}>
              <g className="u-node-body" style={{ animationDelay: `${i * 0.05}s` }}>
                <text className="initials" textAnchor="middle" dy="0.35em">
                  {initials(n.name)}
                </text>
              </g>
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}
