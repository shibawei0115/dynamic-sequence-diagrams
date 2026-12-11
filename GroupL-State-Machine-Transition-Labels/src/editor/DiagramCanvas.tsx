/** SVG rendering of a VisibleGraph. Stateless: all behaviour comes in through `handlers`. */
import type { MouseEvent, PointerEvent, Ref } from 'react';
import {
  clampLabelAnchor,
  DEFAULT_LABEL_ANCHOR,
  DEFAULT_LABEL_STYLE,
  formatTransitionLabelLines,
} from '../model/interactionLabel';
import type { Point, VisibleEdge, VisibleGraph, VisibleNode, VisibleRegion } from '../types/graph';
import { boxCenter, drawEdges, polylinePath, type Viewport } from './geometry';
import type { Mode, Selection } from './useDiagramInteraction';

export interface CanvasHandlers {
  onBackgroundPointerDown(event: PointerEvent): void;
  onBackgroundContextMenu(event: MouseEvent): void;
  onRegionContextMenu(event: MouseEvent, regionId: string): void;
  onNodePointerDown(event: PointerEvent, node: VisibleNode): void;
  onNodeContextMenu(event: MouseEvent, node: VisibleNode): void;
  onEdgePointerDown(event: PointerEvent, edge: VisibleEdge): void;
  onEdgeDoubleClick(event: MouseEvent, edge: VisibleEdge): void;
  onEdgeContextMenu?(event: MouseEvent, edge: VisibleEdge): void;
  onLabelPointerDown?(event: PointerEvent, edge: VisibleEdge): void;
  onLabelDoubleClick?(event: MouseEvent, edge: VisibleEdge): void;
  onLabelContextMenu?(event: MouseEvent, edge: VisibleEdge): void;
  onWaypointPointerDown(event: PointerEvent, edge: VisibleEdge, waypoints: Point[], index: number): void;
  onWaypointContextMenu(event: MouseEvent, edge: VisibleEdge, index: number): void;
}

export interface DiagramCanvasProps {
  graph: VisibleGraph;
  viewport: Viewport;
  selection: Selection | null;
  mode: Mode;
  pendingSource: string | null;
  handlers: CanvasHandlers;
  svgRef?: Ref<SVGSVGElement>;
}

const classes = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

/** Parents first, so that nested regions are painted (and right-clicked) on top. */
function outermostFirst(regions: VisibleRegion[]): VisibleRegion[] {
  const byId = new Map(regions.map((region) => [region.id, region]));
  const depth = (region: VisibleRegion) => {
    let count = 0;
    for (let id = region.parentId; id && count < regions.length; id = byId.get(id)?.parentId ?? null) count++;
    return count;
  };
  return [...regions].sort((a, b) => depth(a) - depth(b));
}

function ArrowHead({ id }: { id: string }) {
  return (
    <marker
      id={id}
      viewBox="0 0 10 10"
      refX="10"
      refY="5"
      markerWidth="10"
      markerHeight="10"
      markerUnits="userSpaceOnUse"
      orient="auto"
    >
      <path d="M0 0 L10 5 L0 10 Z" />
    </marker>
  );
}

/** Computes a point at normalized arc-length `t` along `points`, shifted perpendicularly by `normalOffset`. */
export function computeLabelWorldPosition(
  points: Point[],
  t = DEFAULT_LABEL_ANCHOR.t,
  normalOffset = DEFAULT_LABEL_ANCHOR.normalOffset,
): Point {
  if (points.length === 0) return { x: 0, y: 0 };
  if (points.length === 1) return { x: points[0].x, y: points[0].y + normalOffset };

  const segLengths: number[] = [];
  let totalLength = 0;
  for (let i = 0; i + 1 < points.length; i++) {
    const len = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
    segLengths.push(len);
    totalLength += len;
  }

  if (totalLength === 0) {
    return { x: points[0].x, y: points[0].y + normalOffset };
  }

  const clampedT = Math.max(0, Math.min(1, t));
  const targetDist = clampedT * totalLength;

  let acc = 0;
  for (let i = 0; i < segLengths.length; i++) {
    const len = segLengths[i];
    if (acc + len >= targetDist || i === segLengths.length - 1) {
      const localRatio = len > 0 ? Math.max(0, Math.min(1, (targetDist - acc) / len)) : 0;
      const a = points[i];
      const b = points[i + 1];
      const baseX = a.x + (b.x - a.x) * localRatio;
      const baseY = a.y + (b.y - a.y) * localRatio;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const safeLen = Math.hypot(dx, dy) || 1;
      const nx = -dy / safeLen;
      const ny = dx / safeLen;
      return {
        x: baseX + nx * normalOffset,
        y: baseY + ny * normalOffset,
      };
    }
    acc += len;
  }

  return { x: points[points.length - 1].x, y: points[points.length - 1].y + normalOffset };
}

/** Wraps lines respecting manual line breaks and an approximate character budget for `boxWidth`. */
function wrapLabelLines(lines: string[], boxWidth: number, fontSize: number): string[] {
  const approxCharWidth = Math.max(6, fontSize * 0.58);
  const maxChars = Math.max(10, Math.floor((boxWidth - 12) / approxCharWidth));
  const result: string[] = [];

  for (const rawLine of lines) {
    const paragraphs = rawLine.split('\n');
    for (const para of paragraphs) {
      if (para.length <= maxChars) {
        result.push(para);
        continue;
      }
      let start = 0;
      while (start < para.length) {
        result.push(para.slice(start, start + maxChars));
        start += maxChars;
      }
    }
  }
  return result;
}

export function DiagramCanvas({
  graph,
  viewport,
  selection,
  mode,
  pendingSource,
  handlers,
  svgRef,
}: DiagramCanvasProps) {
  const edges = drawEdges(graph);
  const selectedEdge = selection?.type === 'edge' ? edges.find((item) => item.edge.id === selection.id) : undefined;
  const showHandles = mode === 'select' && selectedEdge && !selectedEdge.edge.isRedirected;

  return (
    <svg
      ref={svgRef}
      className={`diagram-canvas mode-${mode}`}
      onPointerDown={handlers.onBackgroundPointerDown}
      onContextMenu={handlers.onBackgroundContextMenu}
    >
      <defs>
        <ArrowHead id="arrow" />
        <ArrowHead id="arrow-selected" />
      </defs>
      <g transform={`translate(${viewport.x} ${viewport.y}) scale(${viewport.scale})`}>
        {outermostFirst(graph.regions).map((region) => (
          <g
            key={region.id}
            className="region"
            data-region-id={region.id}
            onContextMenu={(event) => handlers.onRegionContextMenu(event, region.id)}
          >
            <rect
              x={region.x}
              y={region.y}
              width={region.width}
              height={region.height}
              rx={10}
              strokeDasharray="6 4"
            />
            <text x={region.x + 10} y={region.y + 18}>
              {region.label ?? region.id}
            </text>
          </g>
        ))}

        {edges.map(({ edge, points }) => {
          const selected = edge.id === selectedEdge?.edge.id;
          const path = polylinePath(points);
          const rawLines = formatTransitionLabelLines(edge);
          const style = { ...DEFAULT_LABEL_STYLE, ...(edge.labelStyle ?? {}) };
          const anchor = clampLabelAnchor(edge.labelAnchor ?? DEFAULT_LABEL_ANCHOR);
          const pos = computeLabelWorldPosition(points, anchor.t, anchor.normalOffset);
          const wrappedLines = wrapLabelLines(rawLines, style.boxWidth, style.fontSize);
          const lineHeight = Math.round(style.fontSize * 1.3);
          const blockHeight = Math.max(lineHeight, wrappedLines.length * lineHeight);
          const textAnchor =
            style.textAlign === 'left' ? 'start' : style.textAlign === 'right' ? 'end' : 'middle';
          const textX =
            style.textAlign === 'left'
              ? -style.boxWidth / 2 + 6
              : style.textAlign === 'right'
                ? style.boxWidth / 2 - 6
                : 0;

          return (
            <g
              key={edge.id}
              className={classes('edge', selected && 'selected', edge.isRedirected && 'redirected')}
              data-edge-id={edge.id}
              onPointerDown={(event) => handlers.onEdgePointerDown(event, edge)}
              onDoubleClick={(event) => handlers.onEdgeDoubleClick(event, edge)}
              onContextMenu={(event) => handlers.onEdgeContextMenu?.(event, edge)}
            >
              <title>{`${edge.originalSource} → ${edge.originalTarget}${
                rawLines.length > 0 ? `\n${rawLines.join('\n')}` : ''
              }`}</title>
              <path className="edge-line" d={path} markerEnd={`url(#${selected ? 'arrow-selected' : 'arrow'})`} />
              {/* Wide invisible stroke so thin lines are easy to hit at any zoom. */}
              <path className="edge-hit" d={path} strokeWidth={14 / viewport.scale} />

              {wrappedLines.length > 0 && (
                <g
                  className={classes('transition-label', selected && 'selected')}
                  data-label-edge-id={edge.id}
                  transform={`translate(${pos.x} ${pos.y})`}
                  style={{ cursor: mode === 'select' ? 'grab' : 'default' }}
                  onPointerDown={(event) => {
                    if (event.button === 0 && mode === 'select') {
                      event.stopPropagation();
                      handlers.onLabelPointerDown?.(event, edge);
                    }
                  }}
                  onDoubleClick={(event) => {
                    event.stopPropagation();
                    handlers.onLabelDoubleClick?.(event, edge);
                  }}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    handlers.onLabelContextMenu?.(event, edge);
                  }}
                >
                  <rect
                    x={-style.boxWidth / 2}
                    y={-blockHeight / 2 - 3}
                    width={style.boxWidth}
                    height={blockHeight + 6}
                    rx={4}
                    fill="#ffffff"
                    fillOpacity={0.92}
                    stroke={selected ? '#2563eb' : '#d1d5db'}
                    strokeWidth={selected ? 1.5 : 0.8}
                  />
                  <text
                    x={textX}
                    y={-blockHeight / 2 + style.fontSize}
                    textAnchor={textAnchor}
                    style={{
                      fontFamily: style.fontFamily,
                      fontSize: `${style.fontSize}px`,
                      fontWeight: style.fontWeight,
                      fill: selected ? '#1d4ed8' : '#111827',
                      userSelect: 'none',
                    }}
                  >
                    {wrappedLines.map((line, idx) => (
                      <tspan key={idx} x={textX} dy={idx === 0 ? 0 : lineHeight}>
                        {line}
                      </tspan>
                    ))}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {graph.nodes.map((node) => {
          const center = boxCenter(node);
          const label = node.label ?? node.id;
          return (
            <g
              key={node.id}
              className={classes(
                'node',
                node.kind === 'state' ? 'state' : 'collapsed',
                node.isUserCreated && 'user-created',
                selection?.type === 'node' && selection.id === node.id && 'selected',
                pendingSource === node.id && 'pending',
              )}
              data-node-id={node.id}
              onPointerDown={(event) => handlers.onNodePointerDown(event, node)}
              onContextMenu={(event) => handlers.onNodeContextMenu(event, node)}
            >
              <title>{`${label} (${Math.round(node.x)}, ${Math.round(node.y)})`}</title>
              {node.kind === 'collapsed-region' ? (
                <>
                  <circle cx={center.x} cy={center.y} r={node.radius ?? node.width / 2} />
                  <text className="expand-icon" x={center.x} y={center.y - 12}>
                    ⊕
                  </text>
                  <text x={center.x} y={center.y + 8}>
                    {label}
                  </text>
                </>
              ) : (
                <>
                  <rect x={node.x} y={node.y} width={node.width} height={node.height} rx={8} />
                  <text x={center.x} y={center.y}>
                    {label}
                  </text>
                </>
              )}
            </g>
          );
        })}

        {showHandles &&
          selectedEdge.waypoints.map((point, index) => (
            <circle
              key={index}
              className={classes('waypoint', selection?.type === 'edge' && selection.waypoint === index && 'active')}
              cx={point.x}
              cy={point.y}
              r={6 / viewport.scale}
              onPointerDown={(event) =>
                handlers.onWaypointPointerDown(event, selectedEdge.edge, selectedEdge.waypoints, index)
              }
              onContextMenu={(event) => handlers.onWaypointContextMenu(event, selectedEdge.edge, index)}
            />
          ))}
      </g>
    </svg>
  );
}
