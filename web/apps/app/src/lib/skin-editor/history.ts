// Undo and redo for the skin editor. Every pointer stroke (press, drag, release) becomes one
// step, however many pixels it touched; undo puts the "before" colours back.
import type { Change, Pixels } from "./pixels";

const LIMIT = 200;

export class History {
  private undoStack: Change[][] = [];
  private redoStack: Change[][] = [];
  private open: Change[] | null = null;

  /** Starts a stroke: changes until `end()` undo together. */
  begin() {
    this.open = [];
  }

  /** Records changes; outside a stroke they're a step of their own. */
  record(changes: Change[]) {
    if (!changes.length) return;
    if (this.open) {
      this.open.push(...changes);
      return;
    }
    this.push(changes);
  }

  end() {
    const step = this.open;
    this.open = null;
    if (step?.length) this.push(step);
  }

  private push(step: Change[]) {
    this.undoStack.push(step);
    if (this.undoStack.length > LIMIT) this.undoStack.shift();
    this.redoStack = [];
  }

  get canUndo() {
    return this.undoStack.length > 0;
  }
  get canRedo() {
    return this.redoStack.length > 0;
  }

  undo(px: Pixels): boolean {
    this.end();
    const step = this.undoStack.pop();
    if (!step) return false;
    // Backwards, so a pixel painted twice in one stroke ends on its first "before".
    for (let k = step.length - 1; k >= 0; k--) {
      const c = step[k] as Change;
      px.data.set(c.before, c.i);
    }
    this.redoStack.push(step);
    return true;
  }

  redo(px: Pixels): boolean {
    const step = this.redoStack.pop();
    if (!step) return false;
    for (const c of step) px.data.set(c.after, c.i);
    this.undoStack.push(step);
    return true;
  }

  clear() {
    this.undoStack = [];
    this.redoStack = [];
    this.open = null;
  }
}
