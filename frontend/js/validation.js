// Shows the backend's rule findings. The rules live only on the server; nothing is decided here.
// The explanations are Hebrew inside the otherwise English editor.
import { validateDesign } from './api/client.js';

// component id -> the worst severity among the findings that name it
export function severitiesOf(findings) {
  const result = new Map();
  for (const { severity, component_ids: ids } of findings) {
    for (const id of ids) if (result.get(id) !== 'error') result.set(id, severity);
  }
  return result;
}

export function summaryOf(findings) {
  const errors = findings.filter((f) => f.severity === 'error').length;
  const warnings = findings.length - errors;
  const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  if (errors) return `Rules: ${count(errors, 'error')} (example)`;
  return warnings ? `Rules: ${count(warnings, 'warning')} (example)` : 'Rules: passed (example)';
}

function el(tag, className, text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function list(findings) {
  const node = el('ul', 'rules-list');
  node.lang = 'he';
  node.dir = 'rtl';
  node.append(...findings.map((finding) => {
    const row = el('li', 'rules-item');
    row.dataset.severity = finding.severity;
    row.append(el('strong', '', finding.severity === 'error' ? 'שגיאה: ' : 'אזהרה: '), document.createTextNode(finding.message));
    return row;
  }));
  return node;
}

// onChange receives the severities to mark: the current findings plus a just-blocked change.
export function mountFindings({ panel, onChange }) {
  let current = [];
  let blocked = [];
  let latest = 0;
  let failure = '';
  panel.setAttribute('aria-live', 'polite');

  function draw() {
    const parts = [];
    if (blocked.length) {
      parts.push(el('p', 'rules-title rules-blocked', 'Change blocked. Your design was not changed.'), list(blocked));
    }
    if (failure) parts.push(el('p', 'rules-title', failure));
    if (current.length) parts.push(el('p', 'rules-title', 'Design rules (example values)'), list(current));
    panel.replaceChildren(...parts);
    panel.hidden = parts.length === 0;
    const summary = failure ? 'Rules: not checked' : summaryOf(current);
    document.querySelectorAll('[data-rules-summary]').forEach((node) => { node.textContent = summary; });
    onChange(severitiesOf([...current, ...blocked]));
  }

  return {
    // Call after every design change.
    async check(design) {
      const request = ++latest;
      blocked = [];
      draw();
      try {
        const report = await validateDesign(design);
        if (request !== latest) return;
        current = report.findings;
        failure = '';
      } catch (error) {
        if (request !== latest) return;
        current = [];
        failure = `The design rules could not be checked: ${error.message}`;
      }
      draw();
    },
    // Call with the error of a refused change; does nothing for other errors.
    block(error) {
      blocked = error.data?.findings ?? [];
      draw();
    },
  };
}
