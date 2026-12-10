import type {
  AugmentedInteraction,
  BehaviorRepresentationKind,
  ExternalEdgeInput,
  LabelAnchor,
  LabelStyle,
  TransitionEdge,
  VisibleEdge,
} from '../types/graph';

type EdgeLike =
  | Pick<TransitionEdge, 'label' | 'interaction' | 'labelDisplayMode'>
  | Pick<VisibleEdge, 'label' | 'interaction' | 'labelDisplayMode'>;

export const DEFAULT_LABEL_STYLE: Required<LabelStyle> = {
  fontFamily: 'system-ui, -apple-system, sans-serif',
  fontSize: 12,
  fontWeight: 'normal',
  textAlign: 'left',
  boxWidth: 220,
  manualBreaks: true,
};

export const DEFAULT_LABEL_ANCHOR: Required<LabelAnchor> = {
  t: 0.5,
  normalOffset: -16,
};

export const MAX_PERPENDICULAR_OFFSET = 90;

export function clampLabelAnchor(anchor: LabelAnchor): Required<LabelAnchor> {
  return {
    t: Math.max(0.05, Math.min(0.95, Number.isFinite(anchor.t) ? anchor.t : DEFAULT_LABEL_ANCHOR.t)),
    normalOffset: Math.max(
      -MAX_PERPENDICULAR_OFFSET,
      Math.min(
        MAX_PERPENDICULAR_OFFSET,
        Number.isFinite(anchor.normalOffset) ? anchor.normalOffset : DEFAULT_LABEL_ANCHOR.normalOffset,
      ),
    ),
  };
}

export function createDefaultInteraction(legacyLabel?: string): AugmentedInteraction {
  const trimmed = legacyLabel?.trim();
  if (!trimmed) {
    return {
      condition: { triggers: [] },
      wrapper: {},
      behavior: {},
    };
  }
  const slashIdx = trimmed.indexOf('/');
  const leftPart = slashIdx >= 0 ? trimmed.slice(0, slashIdx).trim() : trimmed;
  const rightPart = slashIdx >= 0 ? trimmed.slice(slashIdx + 1).trim() : '';

  const bracketMatch = leftPart.match(/^(.*?)\s*\[([^\]]+)\]\s*$/);
  const triggerText = bracketMatch ? bracketMatch[1].trim() : leftPart;
  const guardText = bracketMatch ? bracketMatch[2].trim() : undefined;

  return {
    condition: {
      triggers: triggerText ? triggerText.split(',').map((s) => s.trim()).filter(Boolean) : [],
      localGuard: guardText || undefined,
    },
    wrapper: {},
    behavior: {
      name: rightPart || (!bracketMatch && !slashIdx ? trimmed : undefined),
    },
  };
}

export function getAvailableBehaviorModes(interaction?: AugmentedInteraction): BehaviorRepresentationKind[] {
  const b = interaction?.behavior;
  if (!b) return ['name'];
  const modes: BehaviorRepresentationKind[] = [];
  if (b.smdName?.trim() || b.name?.trim()) modes.push('name');
  if (b.signature?.trim()) modes.push('signature');
  if (b.paRef?.trim()) modes.push('paRef');
  if (b.paExpression?.trim()) modes.push('paExpression');
  return modes.length > 0 ? modes : ['name'];
}

export function getEffectiveBehaviorMode(edge: EdgeLike): BehaviorRepresentationKind {
  const available = getAvailableBehaviorModes(edge.interaction);
  if (edge.labelDisplayMode && available.includes(edge.labelDisplayMode)) {
    return edge.labelDisplayMode;
  }
  return available[0];
}

export function formatBehaviorText(edge: EdgeLike): string {
  const b = edge.interaction?.behavior;
  if (!b) return edge.label?.trim() ?? '';
  const mode = getEffectiveBehaviorMode(edge);

  if (mode === 'name') {
    return (
      b.smdName?.trim() ||
      b.name?.trim() ||
      b.signature?.trim() ||
      b.paRef?.trim() ||
      b.paExpression?.trim() ||
      edge.label?.trim() ||
      ''
    );
  }
  if (mode === 'signature') {
    return b.signature?.trim() || b.smdName?.trim() || b.name?.trim() || b.paRef?.trim() || b.paExpression?.trim() || '';
  }
  if (mode === 'paRef') {
    const ref = b.paRef?.trim();
    if (ref) return ref.startsWith('ref ') ? ref : `ref ${ref}`;
    return b.smdName?.trim() || b.name?.trim() || b.signature?.trim() || b.paExpression?.trim() || '';
  }
  return b.paExpression?.trim() || b.smdName?.trim() || b.name?.trim() || b.signature?.trim() || b.paRef?.trim() || '';
}

export function getEffectiveGuard(interaction?: AugmentedInteraction): string | undefined {
  if (!interaction?.condition) return undefined;
  const parts: string[] = [];
  if (interaction.condition.localGuard?.trim()) {
    parts.push(interaction.condition.localGuard.trim());
  }
  if (interaction.condition.inheritedGuards?.length) {
    for (const g of interaction.condition.inheritedGuards) {
      if (g.trim() && !parts.includes(g.trim())) parts.push(g.trim());
    }
  }
  if (parts.length === 0) return undefined;
  return parts.length === 1 ? parts[0] : parts.map((p) => `(${p})`).join(' && ');
}

export function formatTransitionLabelLines(edge: EdgeLike): string[] {
  const interaction = edge.interaction ?? createDefaultInteraction(edge.label);
  const triggers = (interaction.condition?.triggers ?? []).map((t) => t.trim()).filter(Boolean);
  const guard = getEffectiveGuard(interaction);

  const conditionParts: string[] = [];
  if (triggers.length > 0) conditionParts.push(triggers.join(', '));
  if (guard) conditionParts.push(`[${guard}]`);
  const conditionStr = conditionParts.join(' ');

  const actionLines: string[] = [];
  const precode = interaction.wrapper?.precode?.trim();
  const postcode = interaction.wrapper?.postcode?.trim();
  const behaviorStr = formatBehaviorText(edge).trim();

  if (precode) actionLines.push(precode);
  if (behaviorStr) actionLines.push(behaviorStr);
  if (postcode) actionLines.push(`post: ${postcode}`);

  const lines: string[] = [];
  if (conditionStr && actionLines.length > 0) {
    lines.push(`${conditionStr} / ${actionLines[0]}`);
    for (let i = 1; i < actionLines.length; i++) {
      lines.push(`    ${actionLines[i]}`);
    }
  } else if (conditionStr) {
    lines.push(conditionStr);
  } else if (actionLines.length > 0) {
    lines.push(actionLines[0]);
    for (let i = 1; i < actionLines.length; i++) {
      lines.push(`    ${actionLines[i]}`);
    }
  } else if (edge.label?.trim()) {
    lines.push(edge.label.trim());
  }

  return lines;
}

export function formatTransitionLabelText(edge: EdgeLike): string {
  return formatTransitionLabelLines(edge).join('\n');
}

export function cloneInteraction(inter?: AugmentedInteraction): AugmentedInteraction | undefined {
  if (!inter) return undefined;
  return {
    condition: {
      triggers: Array.isArray(inter.condition?.triggers) ? [...inter.condition.triggers] : [],
      localGuard: inter.condition?.localGuard,
      inheritedGuards: Array.isArray(inter.condition?.inheritedGuards)
        ? [...inter.condition.inheritedGuards]
        : undefined,
      inheritedSources: Array.isArray(inter.condition?.inheritedSources)
        ? [...inter.condition.inheritedSources]
        : undefined,
    },
    wrapper: {
      precode: inter.wrapper?.precode,
      postcode: inter.wrapper?.postcode,
    },
    behavior: {
      name: inter.behavior?.name,
      smdName: inter.behavior?.smdName,
      signature: inter.behavior?.signature,
      paRef: inter.behavior?.paRef,
      paExpression: inter.behavior?.paExpression,
      attributes: inter.behavior?.attributes ? { ...inter.behavior.attributes } : undefined,
    },
  };
}

export function normalizeExternalInteraction(raw: ExternalEdgeInput): AugmentedInteraction | undefined {
  if (raw.interaction) return cloneInteraction(raw.interaction);
  if (typeof raw.label === 'string' && raw.label.trim()) {
    return createDefaultInteraction(raw.label);
  }
  return undefined;
}