// Simulate HTML5 drag-and-drop on a timeline clip button.
// Usage: node simulate-dnd.mjs <fromIdx> <toIdx>
import { execSync } from "node:child_process";

const fromIdx = parseInt(process.argv[2] ?? "0", 10);
const toIdx = parseInt(process.argv[3] ?? "2", 10);

const script = `
(function() {
  const buttons = Array.from(document.querySelectorAll('.h-16 button'));
  if (buttons.length < 2) return JSON.stringify({ error: 'not enough buttons', count: buttons.length });
  const from = buttons[${fromIdx}];
  const to = buttons[${toIdx}];
  if (!from || !to) return JSON.stringify({ error: 'missing button', fromIdx: ${fromIdx}, toIdx: ${toIdx} });

  const makeDT = () => ({
    effectAllowed: 'move',
    dropEffect: 'move',
    data: {},
    setData(t, v) { this.data[t] = String(v); },
    getData(t) { return this.data[t] || ''; },
    types: Object.keys(this.data || {}),
  });

  const fire = (el, type, opts = {}) => {
    const ev = new DragEvent(type, {
      bubbles: true,
      cancelable: true,
      dataTransfer: makeDT(),
      ...opts,
    });
    Object.defineProperty(ev, 'dataTransfer', { value: makeDT(), writable: false });
    el.dispatchEvent(ev);
  };

  fire(from, 'dragstart');
  fire(to, 'dragenter');
  fire(to, 'dragover');
  fire(to, 'drop');
  fire(from, 'dragend');

  return JSON.stringify({
    ok: true,
    beforeOrder: buttons.map(b => b.title),
    afterOrder: Array.from(document.querySelectorAll('.h-16 button')).map(b => b.title),
  });
})();
`;

const out = execSync(
  `agent-browser eval ${JSON.stringify(script)}`,
  { encoding: "utf-8", timeout: 30000 }
);
console.log(out.trim());
