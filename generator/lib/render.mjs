export class RenderError extends Error {
  constructor(message) {
    super(message);
    this.name = "RenderError";
  }
}

// Split into text and tag tokens. "${{" is GitHub Actions syntax, left as text.
function tokenize(src) {
  const out = [];
  let pos = 0;
  let from = 0;
  while (true) {
    const open = src.indexOf("{{", from);
    if (open === -1) break;
    if (open > 0 && src[open - 1] === "$") {
      from = open + 2;
      continue;
    }
    const close = src.indexOf("}}", open + 2);
    if (close === -1) throw new RenderError(`Unclosed "{{" at offset ${open}`);
    if (open > pos) out.push({ text: src.slice(pos, open) });
    out.push({ tag: src.slice(open + 2, close).trim() });
    pos = from = close + 2;
  }
  if (pos < src.length) out.push({ text: src.slice(pos) });
  return out;
}

// Tree: array of {text} | {path} | {if, then, else} | {each, body}
function parse(tokens) {
  let i = 0;
  function block(closers) {
    const nodes = [];
    while (i < tokens.length) {
      const t = tokens[i];
      if (t.text !== undefined) { nodes.push(t); i++; continue; }
      const tag = t.tag;
      if (tag === "else" || tag.startsWith("/")) {
        if (!closers.includes(tag)) throw new RenderError(`Unexpected "{{${tag}}}"`);
        return { nodes, end: tag };
      }
      i++;
      if (tag.startsWith("#if ")) {
        const r = block(["else", "/if"]);
        let alt = [];
        if (r.end === "else") {
          i++;
          const r2 = block(["/if"]);
          alt = r2.nodes;
        }
        i++;
        nodes.push({ if: tag.slice(4).trim(), then: r.nodes, else: alt });
      } else if (tag.startsWith("#each ")) {
        const r = block(["/each"]);
        i++;
        nodes.push({ each: tag.slice(6).trim(), body: r.nodes });
      } else if (tag.startsWith("#")) {
        throw new RenderError(`Unknown block "{{${tag}}}"`);
      } else {
        nodes.push({ path: tag });
      }
    }
    if (closers.length) throw new RenderError(`Missing "{{${closers[closers.length - 1]}}}"`);
    return { nodes };
  }
  return block([]).nodes;
}

function lookup(path, scope) {
  if (path === "@index") return scope.index;
  const parts = path.split(".");
  let cur;
  if (parts[0] === "this") {
    cur = scope.item;
    parts.shift();
  } else {
    cur = scope.root;
  }
  for (const p of parts) {
    if (cur === null || cur === undefined) return undefined;
    cur = cur[p];
  }
  return cur;
}

const truthy = (v) => !(v === undefined || v === null || v === false || v === "" || (Array.isArray(v) && v.length === 0));

function evaluate(nodes, scope) {
  let out = "";
  for (const n of nodes) {
    if (n.text !== undefined) out += n.text;
    else if (n.path !== undefined) {
      const v = lookup(n.path, scope);
      if (v === undefined || v === null) throw new RenderError(`Missing template value: ${n.path}`);
      out += String(v);
    } else if (n.if !== undefined) {
      out += evaluate(truthy(lookup(n.if, scope)) ? n.then : n.else, scope);
    } else {
      const list = lookup(n.each, scope);
      if (list === undefined || list === null) throw new RenderError(`Missing template value: ${n.each}`);
      if (!Array.isArray(list)) throw new RenderError(`Not a list: ${n.each}`);
      list.forEach((item, index) => { out += evaluate(n.body, { root: scope.root, item, index }); });
    }
  }
  return out;
}

export function render(template, ctx) {
  return evaluate(parse(tokenize(template)), { root: ctx });
}
