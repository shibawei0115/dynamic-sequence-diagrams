# Group L Assignment: Dynamic Sequence Diagrams (Layout & Interactive Editing)

## 1. Overview & Role in the Larger System
- **Group:** Group L (Parallel tracks: Groups J, K)
- **Task:** Browser-based layout optimization, interactive editing, and persistence for UML/SysML Sequence Diagrams derived from SBC Process Algebra.
- **Boundary with Other Groups:**
  - **Upstream (Groups R, S — Process Algebra Converter):** Supplies structured sequence diagram data (participants, message occurrences, ordering constraints, and combined fragments).
  - **Downstream (Groups A, B, C — Pretty Sequence Diagrams):** Handles visual styling (specialized arrowheads, activation bar beginnings/endings, lifeline terminations).
  - **Group L Responsibility:** Compute a sensible initial layout, allow interactive repositioning/editing, manage `ignore` and `consider` combined fragments, and persist user edits so reopening restores the exact layout without re-running initial placement.

## 2. Functional Requirements

### 2.1 Automatic Initial Layout Engine
- Determine horizontal ordering of lifelines to minimize visual clutter using a cost function:
  $$\text{Cost} = w_1(\text{fragment widths}) + w_2(\text{message lengths}) + w_3(\text{unwanted lifelines inside fragments})$$
- Keep lifelines participating in the same combined fragment (e.g., `alt`, `par`, `loop`, `opt`) close together so fragment rectangles do not unnecessarily enclose unrelated lifelines.
- Give appropriate importance to larger or nested fragments.
- Use exhaustive search for small lifeline counts and local search (adjacent swaps) for larger diagrams.
- Compute initial vertical (`y`) positions for message occurrences and initial `(x, y, width, height)` bounding boxes for combined fragments.

### 2.2 Interactive Editing (SVG + HTML Controls)
- **Horizontal Lifeline Rearrangement:** Drag lifeline headers horizontally; attached message arrows and enclosing combined fragment rectangles must update accordingly.
- **Vertical Message Dragging:** Drag message arrows (with labels) up or down while preserving sender/receiver attachments. Enforce required event-ordering constraints (e.g., `strict` ordering) or flag conflicts rather than silently corrupting the underlying process algebra semantics.
- **Combined Fragment Adjustment:** Move and resize combined fragment rectangles while preserving nested vs. unrelated fragment distinctions.
- **Simplified Graphics Scope:** Standard arrows and continuously extending vertical lifelines are sufficient; activation bar endings, lifeline terminations, and specialized UML arrow styles are out of scope.

### 2.3 Interactive `ignore` and `consider` Fragments
- **Creation:** Right-click on the diagram to open a context menu (`Create consider block` / `Create ignore block`), then left-click and drag a rectangle to define initial horizontal lifeline coverage and vertical span.
- **Interaction List Editing:** Clicking an `ignore` or `consider` fragment (both process-algebra-generated and user-created) opens an editor to add or remove interaction names (e.g., `i3`, `i7`).
- **Scope Limitation:** Semantic filtering (hiding or altering displayed messages based on the `ignore`/`consider` list) is **not** required; only editing and persisting the list is required.

### 2.4 Persistence & Restoration
- Distinguish between interaction types (e.g., `i1`) and specific diagram occurrences (e.g., `occ_1`, `occ_4`) so repeated interactions maintain independent coordinates.
- Persist lifelines, message occurrences, ordering constraints, combined fragments (including origin: `generated` vs. `user`), and `ignore`/`consider` lists in JSON (`localStorage` plus JSON export/import).
- **No Re-layout on Reopen:** When reopening a saved diagram, restore saved coordinates and lists directly without re-running the initial layout algorithm unless explicitly requested by the user.

## 3. Data Schema & Downstream Output Contract
The persisted JSON structure must expose clear coordinates and semantic mappings so downstream renderers can determine:
- Lifeline heading horizontal positions (`lifelines[].x`)
- Message occurrence vertical positions and endpoints (`messages[].y`, `sender`, `receiver`, `interaction`)
- Combined fragment geometry (`fragments[].x`, `y`, `width`, `height`)
- Participant lifelines, enclosed message occurrences, origin, and `ignore`/`consider` interaction lists (`fragments[].participants`, `messageIds`, `origin`, `interactions`)

## 4. Team Collaboration & Verification (`groupctl`)
- **Work Distribution (3 Members + 3 AI Agents):**
  1. **Layout & Test Cases:** Cost-function optimization, nested fragment bounding calculation, and multi-scenario JSON fixtures.
  2. **Interactive Canvas & Constraints:** SVG rendering, lifeline/fragment drag synchronization, and `strict` event-ordering conflict detection.
  3. **Ignore/Consider & Persistence:** Right-click rectangle creation, interaction list modal editor, `localStorage` persistence, and JSON import/export.
- **Definition of Done:**
  - All core user flows verified in browser (initial layout -> manual drag & constraint check -> right-click `ignore`/`consider` creation & list edit -> save & reload preservation -> JSON export/import).
  - Changes published (`PUB`), peer-reviewed (`REV`), integrated (`INT`) into canonical `main`, and confirmed by human group members (`FINAL`).