// Helpers shared by the interpreter and the built-in services.

export const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const isCallable = (v) => isObj(v) && (v.kind === 'function' || v.kind === 'native');

export function typeName(v) {
  if (v === null) return 'nil';
  if (typeof v === 'number') return 'a number';
  if (typeof v === 'string') return 'text';
  if (typeof v === 'boolean') return 'a true/false value';
  if (Array.isArray(v)) return 'a list';
  if (isCallable(v)) return 'a function';
  if (isObj(v) && v.kind === 'item') return 'an item';
  if (isObj(v) && v.kind === 'service') return 'a service';
  if (isObj(v) && v.kind === 'element') return 'a page element';
  return 'something';
}

export function show(v, nested = false) {
  if (v === null) return 'nil';
  if (typeof v === 'string') return nested ? JSON.stringify(v) : v;
  if (Array.isArray(v)) return `List;(${v.map((x) => show(x, true)).join(', ')})`;
  if (isCallable(v)) return `<function ${v.name}>`;
  if (isObj(v) && v.kind === 'item') {
    return `item ${v.name} {${[...v.props].map(([k, x]) => `${k}: ${show(x, true)}`).join(', ')}}`;
  }
  if (isObj(v) && v.kind === 'service') return `<${v.name}>`;
  if (isObj(v) && v.kind === 'element') {
    const t = v.props.get('text');
    return `<${v.tag}${t === undefined ? '' : ' ' + show(t, true)}>`;
  }
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return String(v);
    // 0.1 + 0.2 is 0.30000000000000004 inside a computer; show the 0.3 a person expects
    return String(Number(v.toPrecision(12)) + 0);
  }
  return String(v);
}

export function valuesEqual(a, b) {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((x, i) => valuesEqual(x, b[i]));
  }
  return a === b;
}
