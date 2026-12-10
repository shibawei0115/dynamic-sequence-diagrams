import type { LabelStyle, TransitionEdge } from '../types/graph';
import { DEFAULT_LABEL_STYLE } from '../model/interactionLabel';

interface LabelFormatPopoverProps {
  edge: TransitionEdge | null;
  onClose(): void;
  onChangeStyle(edgeId: string, style: LabelStyle): void;
}

export function LabelFormatPopover({ edge, onClose, onChangeStyle }: LabelFormatPopoverProps) {
  if (!edge) return null;
  const style = { ...DEFAULT_LABEL_STYLE, ...(edge.labelStyle ?? {}) };

  const update = (patch: Partial<LabelStyle>) => {
    onChangeStyle(edge.id, { ...style, ...patch });
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Format Transition Label">
      <div className="modal-card compact">
        <div className="modal-header">
          <h2>標籤外觀格式（{edge.id}）</h2>
          <button type="button" onClick={onClose}>✕</button>
        </div>

        <div className="modal-body">
          <label>
            Font Family（字型）
            <select value={style.fontFamily} onChange={(e) => update({ fontFamily: e.target.value })}>
              <option value="system-ui, -apple-system, sans-serif">System Sans</option>
              <option value="ui-monospace, Consolas, monospace">Monospace</option>
              <option value="Georgia, 'Times New Roman', serif">Serif</option>
            </select>
          </label>

          <label>
            Font Size（字號：{style.fontSize}px）
            <input
              type="range"
              min={10}
              max={22}
              value={style.fontSize}
              onChange={(e) => update({ fontSize: Number(e.target.value) })}
            />
          </label>

          <label>
            Font Weight（粗細）
            <select
              value={style.fontWeight}
              onChange={(e) => update({ fontWeight: e.target.value as 'normal' | 'bold' })}
            >
              <option value="normal">Normal（一般）</option>
              <option value="bold">Bold（粗體）</option>
            </select>
          </label>

          <label>
            Alignment（對齊）
            <select
              value={style.textAlign}
              onChange={(e) => update({ textAlign: e.target.value as 'left' | 'center' | 'right' })}
            >
              <option value="left">Left（靠左）</option>
              <option value="center">Center（置中）</option>
              <option value="right">Right（靠右）</option>
            </select>
          </label>

          <label>
            Text-box Width（文字框寬度：{style.boxWidth}px，自動換行）
            <input
              type="range"
              min={90}
              max={420}
              step={10}
              value={style.boxWidth}
              onChange={(e) => update({ boxWidth: Number(e.target.value) })}
            />
          </label>
        </div>

        <div className="modal-footer">
          <button type="button" onClick={() => onChangeStyle(edge.id, { ...DEFAULT_LABEL_STYLE })}>
            重設格式
          </button>
          <button type="button" className="primary" onClick={onClose}>完成</button>
        </div>
      </div>
    </div>
  );
}