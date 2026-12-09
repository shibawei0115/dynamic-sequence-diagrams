/**
 * State Machine Transition Label Subsystem
 * 依據 TaskStateMachineTransitionLabelDisplaying_L_2.docx 實作：
 * 1. 嚴格分離 Behavioral Information、Displayed Information 與 Visual Formatting
 * 2. 支援 Condition (triggers + localGuard + inheritedGuards)、Wrapper (precode / post:) 與 Behavior
 * 3. 支援直線、曲線、自環邊的相對座標定位與距離約束拖曳
 * 4. 支援獨立文字格式（字型、大小、粗細、對齊、寬度自動換行、手動換行）
 * 5. 支援穩定 edgeId / interactionId 的 JSON 持久化儲存與還原
 */
(function (global) {
  "use strict";

  const STORAGE_KEY = "smd_transition_label_subsystem_v2";
  const MAX_NORMAL_OFFSET = 68; // 允許垂直偏離邊的最大距離（像素），避免跨到圖的另一側

  /**
   * 預設驗收測試資料集（涵蓋規格書第 13 節所有測試情境）
   */
  function createDefaultSmdModel() {
    return {
      states: [
        { id: "state_idle", name: "Idle", x: 90, y: 140, w: 110, h: 52 },
        { id: "state_validating", name: "Validating", x: 420, y: 140, w: 120, h: 52 },
        { id: "state_processing", name: "Processing", x: 760, y: 140, w: 130, h: 52 },
        { id: "state_completed", name: "Completed", x: 420, y: 380, w: 130, h: 52 }
      ],
      edges: [
        // 測試 1：完整包含 trigger + localGuard + inheritedGuards + precode + name/signature/PA + postcode
        {
          edgeId: "edge_start_process",
          sourceId: "state_idle",
          targetId: "state_validating",
          curveOffset: 0,
          interaction: {
            interactionId: "int_process_order",
            condition: {
              triggers: ["start"],
              localGuard: "i < 3",
              inheritedGuards: [
                { condition: "ready", source: "ProcessAlgebra::MainLoop (Line 14)" }
              ]
            },
            wrapper: {
              precode: "i = 0",
              postcode: "i++"
            },
            behavior: {
              name: "ProcessOrder",
              smdName: "",
              operationSignature: "Order.process(In: order; Out: result)",
              paReference: "ref ProcessOrder",
              paExpression: "start -> validate -> post(i++)",
              attributes: {
                transitionKind: "external",
                preconditionHandling: "strict"
              }
            }
          },
          labelConfig: {
            display: { behaviorMode: "auto" },
            layout: {
              t: 0.5,
              normalOffset: -36,
              maxWidth: 215,
              manualBreaks: ["afterCondition", "afterPre", "afterBehavior"]
            },
            style: {
              fontFamily: "Segoe UI, sans-serif",
              fontSize: 13,
              fontWeight: "normal",
              textAlign: "left"
            }
          }
        },
        // 測試 2：僅有 Trigger（不可顯示多餘的 / 或 []）
        {
          edgeId: "edge_trigger_only",
          sourceId: "state_validating",
          targetId: "state_processing",
          curveOffset: -36,
          interaction: {
            interactionId: "int_valid_only",
            condition: { triggers: ["valid"], localGuard: "", inheritedGuards: [] },
            wrapper: { precode: "", postcode: "" },
            behavior: {
              name: "",
              smdName: "",
              operationSignature: "",
              paReference: "",
              paExpression: "",
              attributes: { transitionKind: "external" }
            }
          },
          labelConfig: {
            display: { behaviorMode: "auto" },
            layout: { t: 0.5, normalOffset: -24, maxWidth: 160, manualBreaks: [] },
            style: { fontFamily: "Segoe UI, sans-serif", fontSize: 13, fontWeight: "normal", textAlign: "center" }
          }
        },
        // 測試 3：相鄰邊 + 無 Name 時自動降級顯示 Operation Signature
        {
          edgeId: "edge_retry_loop",
          sourceId: "state_processing",
          targetId: "state_validating",
          curveOffset: 48,
          interaction: {
            interactionId: "int_retry",
            condition: { triggers: ["retry"], localGuard: "attempts < 5", inheritedGuards: [] },
            wrapper: { precode: "attempts++", postcode: "" },
            behavior: {
              name: "",
              smdName: "",
              operationSignature: "Queue.requeue(item)",
              paReference: "ref RetryPolicy",
              paExpression: "",
              attributes: { transitionKind: "external" }
            }
          },
          labelConfig: {
            display: { behaviorMode: "auto" },
            layout: { t: 0.5, normalOffset: 30, maxWidth: 210, manualBreaks: ["afterCondition"] },
            style: { fontFamily: "Segoe UI, sans-serif", fontSize: 13, fontWeight: "normal", textAlign: "left" }
          }
        },
        // 測試 4：自環邊（Self-loop）＋ SMD 專屬名稱優先於一般名稱
        {
          edgeId: "edge_self_poll",
          sourceId: "state_processing",
          targetId: "state_processing",
          isSelfLoop: true,
          interaction: {
            interactionId: "int_poll",
            condition: { triggers: ["after[5s]"], localGuard: "busy", inheritedGuards: [] },
            wrapper: { precode: "", postcode: "tick++" },
            behavior: {
              name: "PollStatusFromServer",
              smdName: "Poll",
              operationSignature: "Monitor.poll()",
              paReference: "",
              paExpression: "",
              attributes: { transitionKind: "internal" }
            }
          },
          labelConfig: {
            display: { behaviorMode: "auto" },
            layout: { t: 0.5, normalOffset: -28, maxWidth: 185, manualBreaks: ["afterCondition"] },
            style: { fontFamily: "Segoe UI, sans-serif", fontSize: 13, fontWeight: "normal", textAlign: "left" }
          }
        },
        // 測試 5：長標籤與多行換行
        {
          edgeId: "edge_finalize",
          sourceId: "state_processing",
          targetId: "state_completed",
          curveOffset: 0,
          interaction: {
            interactionId: "int_finalize",
            condition: { triggers: ["done"], localGuard: "verified && balance >= total", inheritedGuards: [] },
            wrapper: { precode: "auditLog.open()", postcode: "auditLog.close()" },
            behavior: {
              name: "FinalizeTransactionAndNotifyCustomer",
              smdName: "",
              operationSignature: "Billing.commitAndNotify(txId, userEmail)",
              paReference: "ref CommitTx",
              paExpression: "",
              attributes: { transitionKind: "external" }
            }
          },
          labelConfig: {
            display: { behaviorMode: "auto" },
            layout: {
              t: 0.5,
              normalOffset: 36,
              maxWidth: 225,
              manualBreaks: ["afterCondition", "afterPre", "afterBehavior"]
            },
            style: { fontFamily: "Segoe UI, sans-serif", fontSize: 13, fontWeight: "normal", textAlign: "left" }
          }
        }
      ]
    };
  }

  /**
   * 純資料層計算函式（與 UI 渲染解耦，便於模組化重用與測試）
   */
  const LabelEngine = {
    getEffectiveGuard(condition) {
      const parts = [];
      (condition.inheritedGuards || []).forEach(g => {
        if (g && g.condition && g.condition.trim()) parts.push(g.condition.trim());
      });
      if (condition.localGuard && condition.localGuard.trim()) {
        parts.push(condition.localGuard.trim());
      }
      return parts.join(" && ");
    },

    getAvailableBehaviorModes(behavior) {
      const modes = [];
      if ((behavior.smdName && behavior.smdName.trim()) || (behavior.name && behavior.name.trim())) {
        modes.push({ key: "name", label: "Interaction Name" });
      }
      if (behavior.operationSignature && behavior.operationSignature.trim()) {
        modes.push({ key: "signature", label: "Operation Signature" });
      }
      if (behavior.paReference && behavior.paReference.trim()) {
        modes.push({ key: "paReference", label: "Process-Algebra Reference" });
      }
      if (behavior.paExpression && behavior.paExpression.trim()) {
        modes.push({ key: "paExpression", label: "Process-Algebra Expression" });
      }
      return modes;
    },

    resolveDisplayedBehavior(interaction, behaviorMode) {
      const b = interaction.behavior || {};
      const preferredName = (b.smdName && b.smdName.trim()) ? b.smdName.trim() : (b.name || "").trim();

      if (behaviorMode === "name" && preferredName) return preferredName;
      if (behaviorMode === "signature" && b.operationSignature) return b.operationSignature.trim();
      if (behaviorMode === "paReference" && b.paReference) return b.paReference.trim();
      if (behaviorMode === "paExpression" && b.paExpression) return b.paExpression.trim();

      // Auto 預設顯示優先序：SMD Name -> Name -> Operation Signature -> PA Reference -> PA Expression
      if (preferredName) return preferredName;
      if (b.operationSignature && b.operationSignature.trim()) return b.operationSignature.trim();
      if (b.paReference && b.paReference.trim()) return b.paReference.trim();
      if (b.paExpression && b.paExpression.trim()) return b.paExpression.trim();
      return "";
    },

    formatLabelLines(edge) {
      const { interaction, labelConfig } = edge;
      const { condition, wrapper } = interaction;
      const breaks = new Set((labelConfig.layout && labelConfig.layout.manualBreaks) || []);

      const triggerStr = (condition.triggers || []).map(s => s.trim()).filter(Boolean).join(", ");
      const guardStr = this.getEffectiveGuard(condition);
      let condPart = triggerStr;
      if (guardStr) {
        condPart = condPart ? `${condPart} [${guardStr}]` : `[${guardStr}]`;
      }

      const actionItems = [];
      if (wrapper.precode && wrapper.precode.trim()) {
        actionItems.push({ type: "pre", text: wrapper.precode.trim() });
      }
      const behText = this.resolveDisplayedBehavior(interaction, labelConfig.display.behaviorMode);
      if (behText) {
        actionItems.push({ type: "behavior", text: behText });
      }
      if (wrapper.postcode && wrapper.postcode.trim()) {
        actionItems.push({ type: "post", text: `post: ${wrapper.postcode.trim()}` });
      }

      if (actionItems.length === 0) {
        return condPart ? [condPart] : ["(unlabeled)"];
      }

      const lines = [];
      let currentLine = condPart ? `${condPart} /` : "/";

      if (breaks.has("afterCondition") && condPart) {
        lines.push(currentLine);
        currentLine = "";
      } else {
        currentLine += " ";
      }

      actionItems.forEach((item, idx) => {
        currentLine = currentLine ? `${currentLine}${item.text}` : item.text;
        const isLast = idx === actionItems.length - 1;
        if (!isLast) {
          if ((item.type === "pre" && breaks.has("afterPre")) ||
              (item.type === "behavior" && breaks.has("afterBehavior"))) {
            lines.push(currentLine);
            currentLine = "";
          } else {
            currentLine += " ; ";
          }
        }
      });

      if (currentLine) lines.push(currentLine);
      return lines;
    }
  };

  /**
   * 幾何定位引擎（支援直線、二次貝茲曲線、自環邊）
   */
  function getEdgeGeometry(model, edge) {
    const s = model.states.find(st => st.id === edge.sourceId);
    const t = model.states.find(st => st.id === edge.targetId);
    if (!s || !t) return null;

    const sc = { x: s.x + s.w / 2, y: s.y + s.h / 2 };
    if (edge.isSelfLoop || edge.sourceId === edge.targetId) {
      const p0 = { x: s.x + s.w * 0.75, y: s.y };
      const p1 = { x: s.x + s.w + 48, y: s.y - 78 };
      const p2 = { x: s.x + s.w * 0.25, y: s.y - 78 };
      const p3 = { x: s.x + s.w * 0.35, y: s.y };
      return {
        type: "cubic",
        p0, p1, p2, p3,
        d: `M ${p0.x} ${p0.y} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${p3.x} ${p3.y}`
      };
    }

    const tc = { x: t.x + t.w / 2, y: t.y + t.h / 2 };
    const dx = tc.x - sc.x;
    const dy = tc.y - sc.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    const nx = -uy, ny = ux;

    const p0 = { x: sc.x + ux * (s.w / 2), y: sc.y + uy * (s.h / 2) };
    const p2 = { x: tc.x - ux * (t.w / 2 + 4), y: tc.y - uy * (t.h / 2 + 4) };
    const mid = { x: (p0.x + p2.x) / 2, y: (p0.y + p2.y) / 2 };
    const offset = edge.curveOffset || 0;
    const p1 = { x: mid.x + nx * offset, y: mid.y + ny * offset };

    return {
      type: "quad",
      p0, p1, p2,
      d: `M ${p0.x} ${p0.y} Q ${p1.x} ${p1.y} ${p2.x} ${p2.y}`
    };
  }

  function sampleEdgePoint(geom, t) {
    t = Math.max(0.08, Math.min(0.92, t));
    const mt = 1 - t;
    if (geom.type === "cubic") {
      const { p0, p1, p2, p3 } = geom;
      const x = mt*mt*mt*p0.x + 3*mt*mt*t*p1.x + 3*mt*t*t*p2.x + t*t*t*p3.x;
      const y = mt*mt*mt*p0.y + 3*mt*mt*t*p1.y + 3*mt*t*t*p2.y + t*t*t*p3.y;
      const tx = 3*mt*mt*(p1.x-p0.x) + 6*mt*t*(p2.x-p1.x) + 3*t*t*(p3.x-p2.x);
      const ty = 3*mt*mt*(p1.y-p0.y) + 6*mt*t*(p2.y-p1.y) + 3*t*t*(p3.y-p2.y);
      const len = Math.hypot(tx, ty) || 1;
      return { x, y, nx: -ty / len, ny: tx / len };
    }
    const { p0, p1, p2 } = geom;
    const x = mt*mt*p0.x + 2*mt*t*p1.x + t*t*p2.x;
    const y = mt*mt*p0.y + 2*mt*t*p1.y + t*t*p2.y;
    const tx = 2*mt*(p1.x - p0.x) + 2*t*(p2.x - p1.x);
    const ty = 2*mt*(p1.y - p0.y) + 2*t*(p2.y - p1.y);
    const len = Math.hypot(tx, ty) || 1;
    return { x, y, nx: -ty / len, ny: tx / len };
  }

  function projectToEdge(geom, px, py) {
    let bestT = 0.5;
    let bestDist = Infinity;
    let bestPt = null;
    for (let i = 8; i <= 92; i++) {
      const t = i / 100;
      const pt = sampleEdgePoint(geom, t);
      const d = Math.hypot(px - pt.x, py - pt.y);
      if (d < bestDist) {
        bestDist = d;
        bestT = t;
        bestPt = pt;
      }
    }
    const vx = px - bestPt.x;
    const vy = py - bestPt.y;
    let normalOffset = vx * bestPt.nx + vy * bestPt.ny;
    normalOffset = Math.max(-MAX_NORMAL_OFFSET, Math.min(MAX_NORMAL_OFFSET, normalOffset));
    return { t: bestT, normalOffset };
  }

  /**
   * 掛載互動式狀態機轉移邊標籤面板（不破壞頁面既有 DOM）
   */
  function mountTransitionLabelWorkbench(containerEl) {
    if (!containerEl) return;
    let model = createDefaultSmdModel();
    let selectedEdgeId = model.edges[0].edgeId;
    let hoveredEdgeId = null;

    const styleTag = document.createElement("style");
    styleTag.textContent = `
      .smd-tl-wrap { border: 1px solid #d0d7de; border-radius: 8px; background: #fff; margin: 16px; font-family: "Segoe UI", system-ui, sans-serif; color: #1f2328; overflow: hidden; }
      .smd-tl-bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 8px 12px; background: #f6f8fa; border-bottom: 1px solid #d0d7de; font-size: 13px; }
      .smd-tl-bar button, .smd-tl-bar select, .smd-tl-bar input { padding: 4px 8px; border: 1px solid #d0d7de; border-radius: 4px; background: #fff; font-size: 13px; cursor: pointer; }
      .smd-tl-bar button.active { background: #ddf4ff; border-color: #0969da; color: #0969da; font-weight: 600; }
      .smd-tl-canvas-box { position: relative; height: 500px; background: #fff; }
      .smd-tl-svg { width: 100%; height: 100%; display: block; user-select: none; }
      .smd-st rect { fill: #fff; stroke: #1f2328; stroke-width: 1.8; rx: 10; cursor: move; }
      .smd-st text { font-size: 14px; font-weight: 600; fill: #1f2328; pointer-events: none; }
      .smd-edge-hit { fill: none; stroke: transparent; stroke-width: 16; cursor: pointer; }
      .smd-edge-vis { fill: none; stroke: #1f2328; stroke-width: 1.6; pointer-events: none; }
      .smd-edge.hovered .smd-edge-vis { stroke: #54aeff; stroke-width: 2.2; }
      .smd-edge.selected .smd-edge-vis { stroke: #0969da; stroke-width: 2.6; }
      .smd-lbl-conn { stroke: #0969da; stroke-width: 1.2; stroke-dasharray: 4 3; pointer-events: none; opacity: 0; }
      .smd-lbl.selected .smd-lbl-conn, .smd-lbl.dragging .smd-lbl-conn { opacity: 0.85; }
      .smd-lbl-box { fill: rgba(255,255,255,0.93); stroke: transparent; stroke-width: 1.5; rx: 4; cursor: grab; }
      .smd-lbl:hover .smd-lbl-box { stroke: #8c959f; stroke-dasharray: 3 2; }
      .smd-lbl.selected .smd-lbl-box { fill: #f0f7ff; stroke: #0969da; stroke-dasharray: none; }
      .smd-lbl.dragging .smd-lbl-box { cursor: grabbing; stroke: #cf222e; }
      .smd-lbl-text { padding: 4px 6px; color: #1f2328; line-height: 1.35; word-wrap: break-word; pointer-events: none; }
      .smd-ctx { position: fixed; display: none; min-width: 220px; background: #fff; border: 1px solid #d0d7de; border-radius: 6px; box-shadow: 0 8px 24px rgba(0,0,0,0.18); padding: 4px 0; z-index: 9999; font-size: 13px; }
      .smd-ctx-item { padding: 6px 14px; cursor: pointer; display: flex; justify-content: space-between; position: relative; }
      .smd-ctx-item:hover { background: #f3f4f6; }
      .smd-ctx-sub { display: none; position: absolute; left: 100%; top: -4px; min-width: 210px; background: #fff; border: 1px solid #d0d7de; border-radius: 6px; box-shadow: 0 8px 24px rgba(0,0,0,0.18); padding: 4px 0; }
      .smd-ctx-item:hover > .smd-ctx-sub { display: block; }
      .smd-modal-bg { position: fixed; inset: 0; background: rgba(0,0,0,0.45); display: none; align-items: center; justify-content: center; z-index: 10000; }
      .smd-modal { background: #fff; width: 540px; max-width: 94vw; border-radius: 8px; padding: 18px; box-shadow: 0 12px 32px rgba(0,0,0,0.22); font-size: 13px; }
      .smd-grid { display: grid; grid-template-columns: 140px 1fr; gap: 8px; align-items: center; }
      .smd-grid input, .smd-grid select, .smd-grid textarea { width: 100%; padding: 5px 8px; border: 1px solid #d0d7de; border-radius: 4px; }
      .smd-inh { background: #fff8c5; border: 1px solid #d4a72c; padding: 6px 8px; border-radius: 4px; font-size: 12px; }
    `;
    document.head.appendChild(styleTag);

    containerEl.innerHTML = `
      <div class="smd-tl-wrap">
        <div class="smd-tl-bar">
          <strong>SMD 轉移邊標籤格式：</strong>
          <select id="smd-font">
            <option value="Segoe UI, sans-serif">Segoe UI</option>
            <option value="Consolas, monospace">Consolas</option>
            <option value="Georgia, serif">Georgia</option>
          </select>
          <button id="smd-dec">A-</button>
          <span id="smd-fsize">13px</span>
          <button id="smd-inc">A+</button>
          <button id="smd-bold"><strong>B</strong></button>
          <select id="smd-align">
            <option value="left">靠左</option>
            <option value="center">置中</option>
            <option value="right">靠右</option>
          </select>
          <label>寬度：<input id="smd-width" type="number" min="80" max="450" step="10" value="210" style="width:62px" />px</label>
          <button id="smd-breaks">換行設定...</button>
          <button id="smd-edit-btn">編輯互動...</button>
          <button id="smd-save">儲存 (JSON)</button>
          <button id="smd-load">還原</button>
          <button id="smd-reset">重設範例</button>
        </div>
        <div class="smd-tl-canvas-box">
          <svg class="smd-tl-svg" id="smd-svg">
            <defs>
              <marker id="smd-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#1f2328" />
              </marker>
              <marker id="smd-arr-sel" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#0969da" />
              </marker>
            </defs>
            <g id="smd-edges"></g>
            <g id="smd-states"></g>
            <g id="smd-labels"></g>
          </svg>
        </div>
      </div>

      <div class="smd-ctx" id="smd-ctx">
        <div class="smd-ctx-item" data-act="edit">Edit Interaction...</div>
        <div class="smd-ctx-item"><span>Show Behavior As</span><span>▸</span><div class="smd-ctx-sub" id="smd-sub-beh"></div></div>
        <div class="smd-ctx-item" data-act="open-pa">Open Process Algebra...</div>
        <div class="smd-ctx-item" data-act="breaks">Format Line Breaks...</div>
        <div class="smd-ctx-item" data-act="reset-pos">Reset Label Position</div>
      </div>

      <div class="smd-modal-bg" id="smd-modal-edit">
        <div class="smd-modal">
          <h3 style="margin-top:0">編輯增強型互動（Augmented Interaction）</h3>
          <div class="smd-grid">
            <label>Interaction Name</label><input id="in-name" type="text" />
            <label>SMD-Specific Name</label><input id="in-smd-name" type="text" placeholder="優先顯示於此狀態機圖" />
            <label>Trigger</label><input id="in-trig" type="text" />
            <label>Local Guard</label><input id="in-guard" type="text" />
            <label>Inherited Guards</label><div id="in-inh" class="smd-inh"></div>
            <label>Precode</label><input id="in-pre" type="text" placeholder="不需加 pre:" />
            <label>Postcode</label><input id="in-post" type="text" placeholder="自動顯示 post:" />
            <label>Operation Signature</label><input id="in-sig" type="text" />
            <label>PA Reference</label><input id="in-paref" type="text" />
            <label>PA Expression</label><textarea id="in-paexpr" rows="2"></textarea>
            <label>Transition Kind</label>
            <select id="in-kind"><option value="external">external</option><option value="internal">internal</option><option value="local">local</option></select>
          </div>
          <div style="margin-top:14px; text-align:right;">
            <button id="in-cancel">取消</button>
            <button id="in-save" style="background:#0969da;color:#fff;border-color:#0969da;">儲存變更</button>
          </div>
        </div>
      </div>

      <div class="smd-modal-bg" id="smd-modal-brk">
        <div class="smd-modal">
          <h3 style="margin-top:0">手動換行設定（僅影響視覺排版）</h3>
          <label style="display:block;margin:6px 0"><input type="checkbox" id="cb-brk-cond" /> 在 Condition 與 "/" 後換行</label>
          <label style="display:block;margin:6px 0"><input type="checkbox" id="cb-brk-pre" /> 在 Precode 後換行</label>
          <label style="display:block;margin:6px 0"><input type="checkbox" id="cb-brk-beh" /> 在 Behavior 與 Postcode 間換行</label>
          <div style="margin-top:14px; text-align:right;">
            <button id="brk-cancel">取消</button>
            <button id="brk-apply" style="background:#0969da;color:#fff;border-color:#0969da;">套用</button>
          </div>
        </div>
      </div>
    `;

    const svg = containerEl.querySelector("#smd-svg");
    const gEdges = containerEl.querySelector("#smd-edges");
    const gStates = containerEl.querySelector("#smd-states");
    const gLabels = containerEl.querySelector("#smd-labels");
    const ctxMenu = containerEl.querySelector("#smd-ctx");

    function svgEl(tag, attrs = {}) {
      const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
      Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
      return el;
    }

    function esc(s) {
      return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }

    function getSelEdge() {
      return model.edges.find(e => e.edgeId === selectedEdgeId) || null;
    }

    function render() {
      gEdges.innerHTML = "";
      gStates.innerHTML = "";
      gLabels.innerHTML = "";

      model.states.forEach(st => {
        const g = svgEl("g", { class: "smd-st", transform: `translate(${st.x},${st.y})` });
        const r = svgEl("rect", { width: st.w, height: st.h });
        const t = svgEl("text", { x: st.w / 2, y: st.h / 2 + 5, "text-anchor": "middle" });
        t.textContent = st.name;
        g.append(r, t);

        r.addEventListener("mousedown", e => {
          if (e.button !== 0) return;
          e.stopPropagation();
          const ox = e.clientX - st.x, oy = e.clientY - st.y;
          const mv = ev => { st.x = ev.clientX - ox; st.y = ev.clientY - oy; render(); };
          const up = () => { window.removeEventListener("mousemove", mv); window.removeEventListener("mouseup", up); };
          window.addEventListener("mousemove", mv);
          window.addEventListener("mouseup", up);
        });
        gStates.appendChild(g);
      });

      model.edges.forEach(edge => {
        const isSel = edge.edgeId === selectedEdgeId;
        const isHov = edge.edgeId === hoveredEdgeId;
        const geom = getEdgeGeometry(model, edge);
        if (!geom) return;

        const eg = svgEl("g", { class: `smd-edge ${isSel ? "selected" : ""} ${isHov ? "hovered" : ""}` });
        const hit = svgEl("path", { class: "smd-edge-hit", d: geom.d });
        const vis = svgEl("path", {
          class: "smd-edge-vis",
          d: geom.d,
          "marker-end": isSel ? "url(#smd-arr-sel)" : "url(#smd-arr)"
        });
        eg.append(hit, vis);

        hit.addEventListener("click", e => { e.stopPropagation(); selectedEdgeId = edge.edgeId; ctxMenu.style.display = "none"; render(); });
        hit.addEventListener("mouseenter", () => { hoveredEdgeId = edge.edgeId; render(); });
        hit.addEventListener("mouseleave", () => { hoveredEdgeId = null; render(); });
        hit.addEventListener("contextmenu", e => showCtx(e, edge.edgeId));
        gEdges.appendChild(eg);

        const { layout, style } = edge.labelConfig;
        const anchor = sampleEdgePoint(geom, layout.t);
        const cx = anchor.x + anchor.nx * layout.normalOffset;
        const cy = anchor.y + anchor.ny * layout.normalOffset;

        const lines = LabelEngine.formatLabelLines(edge);
        const boxW = layout.maxWidth || 200;
        const lineH = style.fontSize * 1.4;
        const visLines = lines.reduce((sum, l) => sum + Math.max(1, Math.ceil((l.length * style.fontSize * 0.58) / (boxW - 14))), 0);
        const boxH = Math.max(26, visLines * lineH + 10);
        const bx = cx - boxW / 2;
        const by = cy - boxH / 2;

        const lg = svgEl("g", { class: `smd-lbl ${isSel ? "selected" : ""}` });
        const conn = svgEl("line", { class: "smd-lbl-conn", x1: anchor.x, y1: anchor.y, x2: cx, y2: cy });
        const box = svgEl("rect", { class: "smd-lbl-box", x: bx, y: by, width: boxW, height: boxH });
        const fo = svgEl("foreignObject", { x: bx, y: by, width: boxW, height: boxH, style: "pointer-events:none;" });
        const div = document.createElement("div");
        div.className = "smd-lbl-text";
        div.style.fontFamily = style.fontFamily;
        div.style.fontSize = `${style.fontSize}px`;
        div.style.fontWeight = style.fontWeight;
        div.style.textAlign = style.textAlign;
        div.innerHTML = lines.map(esc).join("<br/>");
        fo.appendChild(div);
        lg.append(conn, box, fo);

        box.addEventListener("mousedown", e => {
          if (e.button !== 0) return;
          e.stopPropagation();
          selectedEdgeId = edge.edgeId;
          ctxMenu.style.display = "none";
          render();
          const rect = svg.getBoundingClientRect();
          const mv = ev => {
            const proj = projectToEdge(getEdgeGeometry(model, edge), ev.clientX - rect.left, ev.clientY - rect.top);
            edge.labelConfig.layout.t = proj.t;
            edge.labelConfig.layout.normalOffset = proj.normalOffset;
            render();
          };
          const up = () => { window.removeEventListener("mousemove", mv); window.removeEventListener("mouseup", up); };
          window.addEventListener("mousemove", mv);
          window.addEventListener("mouseup", up);
        });

        box.addEventListener("dblclick", e => { e.stopPropagation(); openEditor(edge.edgeId); });
        box.addEventListener("contextmenu", e => showCtx(e, edge.edgeId));
        gLabels.appendChild(lg);
      });

      const sel = getSelEdge();
      if (sel) {
        containerEl.querySelector("#smd-font").value = sel.labelConfig.style.fontFamily;
        containerEl.querySelector("#smd-fsize").textContent = `${sel.labelConfig.style.fontSize}px`;
        containerEl.querySelector("#smd-bold").classList.toggle("active", sel.labelConfig.style.fontWeight === "bold");
        containerEl.querySelector("#smd-align").value = sel.labelConfig.style.textAlign;
        containerEl.querySelector("#smd-width").value = sel.labelConfig.layout.maxWidth;
      }
    }

    function showCtx(e, edgeId) {
      e.preventDefault();
      e.stopPropagation();
      selectedEdgeId = edgeId;
      render();
      const edge = getSelEdge();
      const sub = containerEl.querySelector("#smd-sub-beh");
      sub.innerHTML = "";
      const modes = LabelEngine.getAvailableBehaviorModes(edge.interaction.behavior);
      if (!modes.length) {
        sub.innerHTML = `<div class="smd-ctx-item" style="color:#8c959f">（無可切換的行為）</div>`;
      } else {
        const autoEl = document.createElement("div");
        autoEl.className = "smd-ctx-item";
        autoEl.textContent = `${edge.labelConfig.display.behaviorMode === "auto" ? "● " : "○ "}Auto (Default)`;
        autoEl.onclick = () => { edge.labelConfig.display.behaviorMode = "auto"; ctxMenu.style.display = "none"; render(); };
        sub.appendChild(autoEl);
        modes.forEach(m => {
          const it = document.createElement("div");
          it.className = "smd-ctx-item";
          it.textContent = `${edge.labelConfig.display.behaviorMode === m.key ? "● " : "○ "}${m.label}`;
          it.onclick = () => { edge.labelConfig.display.behaviorMode = m.key; ctxMenu.style.display = "none"; render(); };
          sub.appendChild(it);
        });
      }
      ctxMenu.style.display = "block";
      ctxMenu.style.left = `${Math.min(window.innerWidth - 230, e.clientX)}px`;
      ctxMenu.style.top = `${Math.min(window.innerHeight - 180, e.clientY)}px`;
    }

    function openEditor(edgeId) {
      const edge = model.edges.find(e => e.edgeId === edgeId);
      if (!edge) return;
      const { condition, wrapper, behavior } = edge.interaction;
      containerEl.querySelector("#in-name").value = behavior.name || "";
      containerEl.querySelector("#in-smd-name").value = behavior.smdName || "";
      containerEl.querySelector("#in-trig").value = (condition.triggers || []).join(", ");
      containerEl.querySelector("#in-guard").value = condition.localGuard || "";
      containerEl.querySelector("#in-pre").value = wrapper.precode || "";
      containerEl.querySelector("#in-post").value = wrapper.postcode || "";
      containerEl.querySelector("#in-sig").value = behavior.operationSignature || "";
      containerEl.querySelector("#in-paref").value = behavior.paReference || "";
      containerEl.querySelector("#in-paexpr").value = behavior.paExpression || "";
      containerEl.querySelector("#in-kind").value = behavior.attributes?.transitionKind || "external";
      const inh = containerEl.querySelector("#in-inh");
      inh.innerHTML = (condition.inheritedGuards && condition.inheritedGuards.length)
        ? condition.inheritedGuards.map(g => `<div><strong>${esc(g.condition)}</strong>（來源：${esc(g.source)} — 受保護唯讀）</div>`).join("")
        : "無繼承條件";
      containerEl.querySelector("#smd-modal-edit").style.display = "flex";
    }

    // 綁定工具列與對話框事件
    svg.addEventListener("click", () => { selectedEdgeId = null; ctxMenu.style.display = "none"; render(); });
    containerEl.querySelector("#smd-font").onchange = e => { const s = getSelEdge(); if (s) { s.labelConfig.style.fontFamily = e.target.value; render(); } };
    containerEl.querySelector("#smd-inc").onclick = () => { const s = getSelEdge(); if (s) { s.labelConfig.style.fontSize = Math.min(26, s.labelConfig.style.fontSize + 1); render(); } };
    containerEl.querySelector("#smd-dec").onclick = () => { const s = getSelEdge(); if (s) { s.labelConfig.style.fontSize = Math.max(9, s.labelConfig.style.fontSize - 1); render(); } };
    containerEl.querySelector("#smd-bold").onclick = () => { const s = getSelEdge(); if (s) { s.labelConfig.style.fontWeight = s.labelConfig.style.fontWeight === "bold" ? "normal" : "bold"; render(); } };
    containerEl.querySelector("#smd-align").onchange = e => { const s = getSelEdge(); if (s) { s.labelConfig.style.textAlign = e.target.value; render(); } };
    containerEl.querySelector("#smd-width").oninput = e => { const s = getSelEdge(); const v = parseInt(e.target.value, 10); if (s && v >= 80) { s.labelConfig.layout.maxWidth = v; render(); } };
    containerEl.querySelector("#smd-edit-btn").onclick = () => { if (selectedEdgeId) openEditor(selectedEdgeId); };
    containerEl.querySelector("#smd-breaks").onclick = () => {
      const s = getSelEdge(); if (!s) return;
      const b = new Set(s.labelConfig.layout.manualBreaks || []);
      containerEl.querySelector("#cb-brk-cond").checked = b.has("afterCondition");
      containerEl.querySelector("#cb-brk-pre").checked = b.has("afterPre");
      containerEl.querySelector("#cb-brk-beh").checked = b.has("afterBehavior");
      containerEl.querySelector("#smd-modal-brk").style.display = "flex";
    };
    containerEl.querySelector("#brk-cancel").onclick = () => { containerEl.querySelector("#smd-modal-brk").style.display = "none"; };
    containerEl.querySelector("#brk-apply").onclick = () => {
      const s = getSelEdge(); if (!s) return;
      const arr = [];
      if (containerEl.querySelector("#cb-brk-cond").checked) arr.push("afterCondition");
      if (containerEl.querySelector("#cb-brk-pre").checked) arr.push("afterPre");
      if (containerEl.querySelector("#cb-brk-beh").checked) arr.push("afterBehavior");
      s.labelConfig.layout.manualBreaks = arr;
      containerEl.querySelector("#smd-modal-brk").style.display = "none";
      render();
    };
    containerEl.querySelector("#in-cancel").onclick = () => { containerEl.querySelector("#smd-modal-edit").style.display = "none"; };
    containerEl.querySelector("#in-save").onclick = () => {
      const s = getSelEdge(); if (!s) return;
      const { condition, wrapper, behavior } = s.interaction;
      behavior.name = containerEl.querySelector("#in-name").value.trim();
      behavior.smdName = containerEl.querySelector("#in-smd-name").value.trim();
      condition.triggers = containerEl.querySelector("#in-trig").value.split(",").map(x => x.trim()).filter(Boolean);
      condition.localGuard = containerEl.querySelector("#in-guard").value.trim();
      wrapper.precode = containerEl.querySelector("#in-pre").value.trim();
      wrapper.postcode = containerEl.querySelector("#in-post").value.trim();
      behavior.operationSignature = containerEl.querySelector("#in-sig").value.trim();
      behavior.paReference = containerEl.querySelector("#in-paref").value.trim();
      behavior.paExpression = containerEl.querySelector("#in-paexpr").value.trim();
      behavior.attributes = { ...behavior.attributes, transitionKind: containerEl.querySelector("#in-kind").value };
      containerEl.querySelector("#smd-modal-edit").style.display = "none";
      render();
    };
    containerEl.querySelector("#smd-save").onclick = () => { localStorage.setItem(STORAGE_KEY, JSON.stringify(model)); alert("已儲存標籤位置、格式與互動資料！"); };
    containerEl.querySelector("#smd-load").onclick = () => { const raw = localStorage.getItem(STORAGE_KEY); if (raw) { model = JSON.parse(raw); render(); } };
    containerEl.querySelector("#smd-reset").onclick = () => { model = createDefaultSmdModel(); selectedEdgeId = model.edges[0].edgeId; render(); };

    ctxMenu.addEventListener("click", e => {
      const act = e.target.closest(".smd-ctx-item")?.dataset?.act;
      const s = getSelEdge();
      ctxMenu.style.display = "none";
      if (!act || !s) return;
      if (act === "edit") openEditor(s.edgeId);
      if (act === "breaks") containerEl.querySelector("#smd-breaks").click();
      if (act === "reset-pos") { s.labelConfig.layout.t = 0.5; s.labelConfig.layout.normalOffset = -28; render(); }
      if (act === "open-pa") {
        alert(`Process Algebra 編輯器介面：\nInteraction ID: ${s.interaction.interactionId}\nPA Reference: ${s.interaction.behavior.paReference || "(無)"}\nPA Expression: ${s.interaction.behavior.paExpression || "(無)"}`);
      }
    });

    render();
    return { getModel: () => model, setModel: m => { model = m; render(); } };
  }

  // 自動在頁面底部建立容器（或掛載到 #smd-transition-label-root）
  if (typeof document !== "undefined") {
    window.addEventListener("DOMContentLoaded", () => {
      let root = document.getElementById("smd-transition-label-root");
      if (!root) {
        root = document.createElement("div");
        root.id = "smd-transition-label-root";
        document.body.appendChild(root);
      }
      mountTransitionLabelWorkbench(root);
    });
  }

  global.SMDTransitionLabelSubsystem = {
    createDefaultSmdModel,
    LabelEngine,
    mountTransitionLabelWorkbench
  };
})(typeof window !== "undefined" ? window : globalThis);