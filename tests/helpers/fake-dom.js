// DOM simulado mínimo, só para testar as telas em Node.
// Suporta o que src/ui/dom.js e as views usam: criar, anexar, atributos, eventos, foco.

class FakeText {
  constructor(data) { this.nodeType = 3; this.data = data; this.parentNode = null; }
  get textContent() { return this.data; }
  remove() { this.parentNode?.removeChild(this); }
}

class FakeElement {
  constructor(tag) {
    this.nodeType = 1;
    this.tagName = tag.toUpperCase();
    this.childNodes = [];
    this.parentNode = null;
    this.attributes = {};
    this.listeners = {};
    this.className = '';
    this.value = '';
    this.dataset = {};
  }
  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  get textContent() { return this.childNodes.map((n) => n.textContent).join(''); }
  set textContent(v) { this.replaceChildren(String(v)); }

  append(...items) {
    for (const item of items) {
      const node = typeof item === 'string' ? new FakeText(item) : item;
      node.parentNode?.removeChild(node);
      node.parentNode = this;
      this.childNodes.push(node);
    }
  }
  appendChild(node) { this.append(node); return node; }
  removeChild(node) {
    const i = this.childNodes.indexOf(node);
    if (i >= 0) { this.childNodes.splice(i, 1); node.parentNode = null; }
  }
  replaceChildren(...items) {
    for (const c of this.childNodes) c.parentNode = null;
    this.childNodes = [];
    this.append(...items);
  }
  remove() { this.parentNode?.removeChild(this); }

  setAttribute(k, v) { this.attributes[k] = String(v); if (k.startsWith('data-')) this.dataset[k.slice(5)] = String(v); }
  getAttribute(k) { return k in this.attributes ? this.attributes[k] : null; }
  hasAttribute(k) { return k in this.attributes; }
  removeAttribute(k) { delete this.attributes[k]; }

  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
  dispatch(type, extra = {}) {
    const event = {
      type, target: this, key: undefined, defaultPrevented: false, shiftKey: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.stopped = true; },
      ...extra,
    };
    for (let node = this; node && !event.stopped; node = node.parentNode) {
      for (const fn of node.listeners?.[type] ?? []) fn(event);
    }
    return event;
  }
  click() { if (!this.hasAttribute('disabled')) this.dispatch('click'); }
  focus() { globalThis.document.activeElement = this; }
}

export function installFakeDom() {
  const body = new FakeElement('body');
  globalThis.document = {
    body,
    activeElement: null,
    createElement: (tag) => new FakeElement(tag),
    createTextNode: (text) => new FakeText(text),
  };
  return body;
}

// ---------- consultas para os testes ----------
export function* walk(node) {
  yield node;
  for (const child of node.childNodes ?? []) yield* walk(child);
}
export const findAll = (root, pred) => [...walk(root)].filter((n) => n.nodeType === 1 && pred(n));
export const find = (root, pred) => findAll(root, pred)[0] ?? null;
export const hasClass = (n, c) => n.className.split(/\s+/).includes(c);
export const byClass = (root, c) => findAll(root, (n) => hasClass(n, c));
export const buttonByText = (root, text) => find(root, (n) => n.tagName === 'BUTTON' && n.textContent.trim() === text);
export const text = (root) => root.textContent.replace(/\s+/g, ' ').trim();

/** Clica e espera as promessas pendentes (handlers assíncronos) resolverem. */
export async function tap(node) {
  if (!node) throw new Error('elemento não encontrado para o toque');
  node.click();
  await flush();
}
export const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
