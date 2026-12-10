export interface Point {
  x: number;
  y: number;
}

export type BehaviorRepresentationKind = 'name' | 'signature' | 'paRef' | 'paExpression';

export interface InteractionCondition {
  triggers: string[];
  localGuard?: string;
  inheritedGuards?: string[];
  inheritedSources?: string[];
}

export interface InteractionWrapper {
  precode?: string;
  postcode?: string;
}

export interface InteractionBehavior {
  name?: string;
  smdName?: string;
  signature?: string;
  paRef?: string;
  paExpression?: string;
  attributes?: Record<string, unknown>;
}

export interface AugmentedInteraction {
  condition: InteractionCondition;
  wrapper: InteractionWrapper;
  behavior: InteractionBehavior;
}

export interface LabelStyle {
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: 'normal' | 'bold';
  textAlign?: 'left' | 'center' | 'right';
  boxWidth?: number;
  manualBreaks?: boolean;
}

export interface LabelAnchor {
  t: number;
  normalOffset: number;
}

export interface StateNode {
  id: string;
  label?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  regionId: string | null;
  isUserCreated?: boolean;
}

export interface TransitionEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  waypoints: Point[];
  isUserCreated?: boolean;
  interaction?: AugmentedInteraction;
  labelDisplayMode?: BehaviorRepresentationKind;
  labelStyle?: LabelStyle;
  labelAnchor?: LabelAnchor;
}

export interface RegionNode {
  id: string;
  label?: string;
  parentId: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
  collapsed: boolean;
  collapsedPosition?: Point;
  collapsedRadius?: number;
}

export interface StateMachineDocument {
  schemaVersion: '1.0';
  layoutApplied: boolean;
  nodes: StateNode[];
  edges: TransitionEdge[];
  regions: RegionNode[];
  metadata?: Record<string, unknown>;
}

export interface ExternalNodeInput {
  id: string;
  label?: string;
  regionId?: string | null;
  width?: number;
  height?: number;
}

export interface ExternalEdgeInput {
  id?: string;
  source: string;
  target: string;
  label?: string;
  interaction?: AugmentedInteraction;
  labelDisplayMode?: BehaviorRepresentationKind;
  labelStyle?: LabelStyle;
  labelAnchor?: LabelAnchor;
}

export interface ExternalRegionInput {
  id: string;
  label?: string;
  parent?: string | null;
  parentId?: string | null;
  children?: string[];
}

export interface ExternalGraphInput {
  nodes: ExternalNodeInput[];
  edges: ExternalEdgeInput[];
  regions?: ExternalRegionInput[];
  metadata?: Record<string, unknown>;
}

export interface VisibleNode {
  id: string;
  label?: string;
  kind: 'state' | 'collapsed-region';
  x: number;
  y: number;
  width: number;
  height: number;
  radius?: number;
  regionId: string | null;
  sourceRegionId?: string;
  isUserCreated?: boolean;
}

export interface VisibleEdge {
  id: string;
  originalSource: string;
  originalTarget: string;
  displaySource: string;
  displayTarget: string;
  label?: string;
  waypoints: Point[];
  isRedirected: boolean;
  isUserCreated?: boolean;
  interaction?: AugmentedInteraction;
  labelDisplayMode?: BehaviorRepresentationKind;
  labelStyle?: LabelStyle;
  labelAnchor?: LabelAnchor;
}

export interface VisibleRegion {
  id: string;
  label?: string;
  parentId: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface VisibleGraph {
  nodes: VisibleNode[];
  edges: VisibleEdge[];
  regions: VisibleRegion[];
}

export type LayoutDirection = 'LR' | 'TB';

export interface LayoutOptions {
  direction?: LayoutDirection;
  layerSpacing?: number;
  nodeSpacing?: number;
  regionPadding?: number;
  enableCrossingReduction?: boolean;
  crossingSweepIterations?: number;
}

export interface LayoutResult {
  document: StateMachineDocument;
  stats?: {
    reversedEdgeIds: string[];
    dummyNodeCount: number;
    iterationsRun: number;
  };
}

export interface LayoutMetrics {
  edgeCrossings: number;
  nodeOverlaps: number;
  totalEdgeLength: number;
  totalBends: number;
  boundingWidth: number;
  boundingHeight: number;
  boundingArea: number;
  aspectRatio: number;
}

export interface LayoutComparison {
  baseline: LayoutMetrics;
  optimized: LayoutMetrics;
  crossingReductionCount: number;
  crossingReductionPercent: number;
}