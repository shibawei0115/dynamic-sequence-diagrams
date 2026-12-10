import { useCallback, useMemo, useRef, useState } from 'react';
import { backend } from './editor/backend';
import { DiagramCanvas } from './editor/DiagramCanvas';
import { openPreset, presets } from './editor/presets';
import {
  openExternalGraph,
  openSavedDocument,
  runAutoLayout,
  trackLatestRequest,
  type OpenedDocument,
} from './editor/session';
import { useDiagramInteraction } from './editor/useDiagramInteraction';
import {
  cloneInteraction,
  DEFAULT_LABEL_ANCHOR,
  DEFAULT_LABEL_STYLE,
  getAvailableBehaviorModes,
  getEffectiveBehaviorMode,
} from './model/interactionLabel';
import type {
  AugmentedInteraction,
  BehaviorRepresentationKind,
  LabelStyle,
  LayoutComparison,
  LayoutMetrics,
  StateMachineDocument,
  TransitionEdge,
} from './types/graph';
import { LabelFormatPopover } from './ui/LabelFormatPopover';
import { MetricsPanel } from './ui/MetricsPanel';
import { Toolbar } from './ui/Toolbar';
import { TransitionLabelModal } from './ui/TransitionLabelModal';

const SAVE_FILE_NAME = 'state-machine-layout.json';

const BEHAVIOR_MODE_LABELS: Record<BehaviorRepresentationKind, string> = {
  name: 'Interaction Name',
  signature: 'Operation Signature',
  paRef: 'Process Algebra Reference',
  paExpression: 'Process Algebra Expression',
};

export function App() {
  const [doc, setDoc] = useState<StateMachineDocument | null>(null);
  const [comparison, setComparison] = useState<LayoutComparison | null>(null);
  const [status, setStatus] = useState({ text: '載入範例或匯入 JSON 開始。', isError: false });
  const [editingEdgeId, setEditingEdgeId] = useState<string | null>(null);
  const [formattingEdgeId, setFormattingEdgeId] = useState<string | null>(null);

  const notify = useCallback((text: string) => setStatus({ text, isError: false }), []);
  const editor = useDiagramInteraction(doc, setDoc, notify);
  const lastMetrics = useRef<LayoutMetrics | null>(null);

  // Defer O(E^2) metric recomputation while actively dragging so large graphs stay responsive.
  const metrics = useMemo(() => {
    if (!doc) {
      lastMetrics.current = null;
      return null;
    }
    if (editor.isDragging && lastMetrics.current) {
      return lastMetrics.current;
    }
    const evaluated = backend.evaluateLayout(doc);
    lastMetrics.current = evaluated;
    return evaluated;
  }, [doc, editor.isDragging]);

  const fail = (action: string, error: unknown) =>
    setStatus({ text: `${action}失敗：${error instanceof Error ? error.message : String(error)}`, isError: true });

  const open = (action: string, produce: () => OpenedDocument) => {
    try {
      const opened = produce();
      setDoc(opened.doc);
      setComparison(opened.comparison);
      setEditingEdgeId(null);
      setFormattingEdgeId(null);
      editor.reset();
      editor.fitToView(opened.doc);
      notify(opened.notice ?? `${action}完成。`);
    } catch (error) {
      fail(action, error);
    }
  };

  const [startOpenRequest] = useState(trackLatestRequest);

  const openFile = (action: string, file: File, parse: (text: string) => OpenedDocument) => {
    const isLatest = startOpenRequest();
    file.text().then(
      (text) => {
        if (isLatest()) open(action, () => parse(text));
      },
      (error: unknown) => {
        if (isLatest()) fail(action, error);
      },
    );
  };

  const loadPreset = (index: number) => {
    startOpenRequest();
    open('載入範例', () => openPreset(presets[index]));
  };

  const save = () => {
    if (!doc) return;
    const url = URL.createObjectURL(new Blob([backend.exportDocument(doc)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = SAVE_FILE_NAME;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    notify(`已匯出 ${SAVE_FILE_NAME}。`);
  };

  const updateEdge = useCallback(
    (edgeId: string, updater: (edge: TransitionEdge) => TransitionEdge) => {
      setDoc((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          edges: prev.edges.map((e) => (e.id === edgeId ? updater(e) : e)),
        };
      });
    },
    [],
  );

  const handleSaveInteraction = (edgeId: string, updated: AugmentedInteraction) => {
    updateEdge(edgeId, (edge) => ({
      ...edge,
      interaction: cloneInteraction(updated),
      label: updated.behavior.smdName?.trim() || updated.behavior.name?.trim() || edge.label,
    }));
    notify(`已更新轉移 ${edgeId} 的互動內容。`);
  };

  const handleChangeBehaviorMode = (edgeId: string, mode: BehaviorRepresentationKind) => {
    updateEdge(edgeId, (edge) => ({
      ...edge,
      labelDisplayMode: mode,
    }));
    notify(`已切換轉移 ${edgeId} 的行為顯示為：${BEHAVIOR_MODE_LABELS[mode]}。`);
  };

  const handleChangeStyle = (edgeId: string, nextStyle: LabelStyle) => {
    updateEdge(edgeId, (edge) => ({
      ...edge,
      labelStyle: { ...DEFAULT_LABEL_STYLE, ...nextStyle },
    }));
  };

  const handleResetLabelPosition = (edgeId: string) => {
    updateEdge(edgeId, (edge) => ({
      ...edge,
      labelAnchor: { ...DEFAULT_LABEL_ANCHOR },
    }));
    notify(`已重設轉移 ${edgeId} 的標籤位置。`);
  };

  const selectedTransitionEdge = useMemo(() => {
    if (!doc || editor.selection?.type !== 'edge') return null;
    return doc.edges.find((e) => e.id === editor.selection?.id) ?? null;
  }, [doc, editor.selection]);

  const editingEdge = useMemo(() => {
    if (!doc || !editingEdgeId) return null;
    return doc.edges.find((e) => e.id === editingEdgeId) ?? null;
  }, [doc, editingEdgeId]);

  const formattingEdge = useMemo(() => {
    if (!doc || !formattingEdgeId) return null;
    return doc.edges.find((e) => e.id === formattingEdgeId) ?? null;
  }, [doc, formattingEdgeId]);

  const availableModes = useMemo(
    () => (selectedTransitionEdge ? getAvailableBehaviorModes(selectedTransitionEdge.interaction) : []),
    [selectedTransitionEdge],
  );
  const currentBehaviorMode = selectedTransitionEdge
    ? getEffectiveBehaviorMode(selectedTransitionEdge)
    : 'name';

  const modeHint =
    editor.mode === 'add-state'
      ? '點畫布放置新狀態（Esc 取消）'
      : editor.mode === 'add-transition'
        ? editor.pendingSource
          ? '再點目標節點；點同一個節點會建立自環（Esc 取消）'
          : '先點來源節點（Esc 取消）'
        : '拖曳節點或空白處、滾輪縮放；點連線或標籤可高亮與操作，點折點可拖曳';

  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>State Machine Diagram Layout Editor</h1>
      </header>
      <Toolbar
        presetNames={presets.map((preset) => preset.name)}
        hasDocument={doc !== null}
        mode={editor.mode}
        onLoadPreset={loadPreset}
        onImportExternal={(file) => openFile('匯入外部 JSON', file, openExternalGraph)}
        onSave={save}
        onLoadSaved={(file) => openFile('載入儲存檔', file, openSavedDocument)}
        onAutoLayout={() => doc && open('自動排版', () => runAutoLayout(doc))}
        onFitView={() => doc && editor.fitToView(doc)}
        onModeChange={editor.setMode}
      />
      <main className="app-main">
        <section className="canvas-area">
          {selectedTransitionEdge && (
            <div className="label-inspector-bar" role="region" aria-label="Transition Label Controls">
              <strong>Transition {selectedTransitionEdge.id}：</strong>
              <button type="button" onClick={() => setEditingEdgeId(selectedTransitionEdge.id)}>
                編輯互動 (Edit Interaction)
              </button>
              <button type="button" onClick={() => setFormattingEdgeId(selectedTransitionEdge.id)}>
                字型與排版 (Format Label)
              </button>
              <button type="button" onClick={() => handleResetLabelPosition(selectedTransitionEdge.id)}>
                重設標籤位置
              </button>
              {availableModes.length > 0 && (
                <label className="inline-select">
                  顯示行為：
                  <select
                    value={currentBehaviorMode}
                    onChange={(e) =>
                      handleChangeBehaviorMode(
                        selectedTransitionEdge.id,
                        e.target.value as BehaviorRepresentationKind,
                      )
                    }
                  >
                    {availableModes.map((m) => (
                      <option key={m} value={m}>
                        {BEHAVIOR_MODE_LABELS[m]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}

          <DiagramCanvas
            svgRef={editor.svgRef}
            graph={editor.graph}
            viewport={editor.viewport}
            selection={editor.selection}
            mode={editor.mode}
            pendingSource={editor.pendingSource}
            handlers={editor.handlers}
          />
          {!doc && <p className="canvas-hint">載入範例或匯入外部 JSON 開始</p>}
          {editor.menu && (
            <div className="context-menu" role="menu" style={{ left: editor.menu.x, top: editor.menu.y }}>
              <button type="button" role="menuitem" onClick={editor.runMenuAction}>
                {editor.menu.collapse ? 'Collapse Region' : 'Expand Region'}
              </button>
            </div>
          )}
        </section>
        <MetricsPanel current={metrics} comparison={comparison} />
      </main>
      <footer className="status-bar">
        <span role="status" className={status.isError ? 'error' : undefined}>
          {status.text}
        </span>
        <span className="mode-hint">{modeHint}</span>
      </footer>

      <TransitionLabelModal
        edge={editingEdge}
        onClose={() => setEditingEdgeId(null)}
        onSave={handleSaveInteraction}
        onOpenProcessAlgebra={(target) => notify(`Process Algebra 目標：${target}（PA 編輯器尚未整合，已保留參照／運算式）。`)}
      />

      <LabelFormatPopover
        edge={formattingEdge}
        onClose={() => setFormattingEdgeId(null)}
        onChangeStyle={handleChangeStyle}
      />
    </div>
  );
}
