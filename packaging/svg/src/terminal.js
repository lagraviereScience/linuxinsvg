/*
 * SvgTerminal: draws an xterm.js (headless) buffer as SVG text.
 *
 * Each screen row is a <g> holding background rectangles and one <text>
 * with a <tspan> per run of identically styled cells. Every run gets an
 * explicit x position and textLength, so columns line up whatever monospace
 * font the browser picks. Rows are only rebuilt when their content changes.
 */
"use strict";

class SvgTerminal {
  constructor({ Terminal, rowsGroup, cursor, scrollbar, cols = 80, rows = 24, cellWidth = 12, cellHeight = 24 }) {
    this.cols = cols;
    this.rows = rows;
    this.cw = cellWidth;
    this.ch = cellHeight;
    this.cursorEl = cursor;
    this.scrollbar = scrollbar;
    this.originX = Number(cursor.getAttribute("x"));
    this.originY = Number(cursor.getAttribute("y"));
    this.term = new Terminal({ cols, rows, scrollback: 3000, allowProposedApi: true });
    this.cursorVisible = true;
    this.active = true;
    this.pending = [];
    this.scheduled = false;
    this.rowHashes = new Array(rows).fill("");
    this.rowEls = [];
    for (let y = 0; y < rows; y++) {
      const g = document.createElementNS(SvgTerminal.NS, "g");
      g.setAttribute("transform", `translate(0 ${y * this.ch})`);
      rowsGroup.appendChild(g);
      this.rowEls.push(g);
    }
    // DECTCEM (show/hide cursor) tracking.
    for (const final of ["h", "l"]) {
      this.term.parser.registerCsiHandler({ prefix: "?", final }, params => {
        if (params.includes(25)) this.cursorVisible = final === "h";
        return false;
      });
    }
    this.palette = SvgTerminal.buildPalette();
  }

  static buildPalette() {
    const p = ["#1b1f27", "#f87171", "#4ade80", "#facc15", "#60a5fa", "#e879f9", "#22d3ee", "#d7dce5",
      "#64748b", "#fca5a5", "#86efac", "#fde047", "#93c5fd", "#f0abfc", "#67e8f9", "#ffffff"];
    const steps = [0, 95, 135, 175, 215, 255];
    for (const r of steps) for (const g of steps) for (const b of steps) p.push(`rgb(${r},${g},${b})`);
    for (let i = 0; i < 24; i++) { const v = 8 + i * 10; p.push(`rgb(${v},${v},${v})`); }
    return p;
  }

  write(bytes) {
    this.pending.push(bytes);
    if (this.scheduled) return;
    this.scheduled = true;
    requestAnimationFrame(() => {
      this.scheduled = false;
      const chunks = this.pending;
      this.pending = [];
      let size = 0;
      for (const c of chunks) size += c.length;
      const all = new Uint8Array(size);
      let o = 0;
      for (const c of chunks) { all.set(c, o); o += c.length; }
      this.term.write(all, () => this.render());
    });
  }

  colour(cell, fg) {
    const n = fg ? cell.getFgColor() : cell.getBgColor();
    const isDefault = fg ? cell.isFgDefault() : cell.isBgDefault();
    if (isDefault) return null;
    if (fg ? cell.isFgRGB() : cell.isBgRGB()) return "#" + (n & 0xffffff).toString(16).padStart(6, "0");
    return this.palette[n] || null;
  }

  render() {
    const buf = this.term.buffer.active;
    const cell = buf.getNullCell();
    for (let y = 0; y < this.rows; y++) {
      const line = buf.getLine(buf.viewportY + y);
      const runs = [];
      let run = null;
      for (let x = 0; line && x < this.cols; x++) {
        line.getCell(x, cell);
        const width = cell.getWidth();
        if (width === 0) continue;
        let fg = this.colour(cell, true);
        let bg = this.colour(cell, false);
        const bold = cell.isBold() !== 0;
        if (bold && !cell.isFgRGB() && !cell.isFgDefault() && cell.getFgColor() < 8) fg = this.palette[cell.getFgColor() + 8];
        if (cell.isInverse()) [fg, bg] = [bg || "#0b0d12", fg || "#d7dce5"];
        const style = [fg, bg, bold, cell.isItalic(), cell.isUnderline(), cell.isDim()].join("|");
        if (!run || run.style !== style) {
          run = { style, x, fg, bg, bold, italic: cell.isItalic() !== 0, underline: cell.isUnderline() !== 0,
            dim: cell.isDim() !== 0, text: "", cells: 0 };
          runs.push(run);
        }
        const chars = cell.getChars();
        run.text += cell.isInvisible() ? " ".repeat(width) : (chars || " ") + (width === 2 ? "" : "");
        run.cells += width;
      }
      const hash = JSON.stringify(runs.map(r => [r.style, r.x, r.text]));
      if (hash === this.rowHashes[y]) continue;
      this.rowHashes[y] = hash;
      const g = this.rowEls[y];
      g.replaceChildren();
      const text = document.createElementNS(SvgTerminal.NS, "text");
      text.setAttribute("y", String(this.ch - 6));
      for (const r of runs) {
        if (r.bg) {
          const rect = document.createElementNS(SvgTerminal.NS, "rect");
          rect.setAttribute("x", String(r.x * this.cw));
          rect.setAttribute("width", String(r.cells * this.cw));
          rect.setAttribute("height", String(this.ch));
          rect.setAttribute("fill", r.bg);
          g.appendChild(rect);
        }
        const trimmed = r.text.replace(/\s+$/, "");
        if (!trimmed && !r.underline) continue;
        const span = document.createElementNS(SvgTerminal.NS, "tspan");
        const shown = r.underline ? r.text : trimmed;
        span.setAttribute("x", String(r.x * this.cw));
        span.setAttribute("textLength", String([...shown].length * this.cw));
        span.setAttribute("lengthAdjust", "spacingAndGlyphs");
        if (r.fg) span.setAttribute("fill", r.fg);
        if (r.bold) span.setAttribute("font-weight", "700");
        if (r.italic) span.setAttribute("font-style", "italic");
        if (r.underline) span.setAttribute("text-decoration", "underline");
        if (r.dim) span.setAttribute("opacity", "0.6");
        span.textContent = shown;
        text.appendChild(span);
      }
      g.appendChild(text);
    }
    const atBottom = buf.viewportY === buf.baseY;
    this.cursorEl.setAttribute("x", String(this.originX + Math.min(buf.cursorX, this.cols - 1) * this.cw));
    this.cursorEl.setAttribute("y", String(this.originY + buf.cursorY * this.ch));
    this.cursorEl.setAttribute("visibility", this.active && this.cursorVisible && atBottom ? "visible" : "hidden");
    const total = buf.baseY + this.rows;
    const track = this.rows * this.ch;
    if (buf.baseY > 0) {
      const h = Math.max(20, track * this.rows / total);
      this.scrollbar.setAttribute("height", String(h));
      this.scrollbar.setAttribute("y", String(this.originY + (track - h) * buf.viewportY / buf.baseY));
    } else {
      this.scrollbar.setAttribute("height", "0");
    }
  }

  scroll(lines) {
    this.term.scrollLines(lines);
    this.render();
  }

  // Plain text of the visible screen, for tests and accessibility.
  screenText() {
    const buf = this.term.buffer.active;
    const out = [];
    for (let y = 0; y < this.rows; y++) {
      const line = buf.getLine(buf.viewportY + y);
      out.push(line ? line.translateToString(true) : "");
    }
    return out.join("\n");
  }

  // Full scrollback plus screen as plain text.
  allText() {
    const buf = this.term.buffer.active;
    const out = [];
    for (let y = 0; y < buf.length; y++) out.push(buf.getLine(y).translateToString(true));
    return out.join("\n");
  }

  reset() {
    this.term.reset();
    this.rowHashes.fill("");
    for (const g of this.rowEls) g.replaceChildren();
    this.cursorVisible = true;
    this.render();
  }
}
SvgTerminal.NS = "http://www.w3.org/2000/svg";
