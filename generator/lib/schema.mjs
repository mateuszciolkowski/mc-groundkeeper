// Minimal JSON-Schema subset validator: type, required, properties,
// additionalProperties:false, enum, items, minLength, minItems.
const typeOk = {
  object: (v) => v !== null && typeof v === "object" && !Array.isArray(v),
  array: Array.isArray,
  string: (v) => typeof v === "string",
  boolean: (v) => typeof v === "boolean",
  integer: Number.isInteger,
};

export function validate(schema, value) {
  const errors = [];
  const walk = (s, v, path) => {
    const at = path || "(root)";
    if (s.type && !typeOk[s.type](v)) {
      errors.push(`${at}: must be ${s.type}`);
      return;
    }
    if (s.enum && !s.enum.includes(v)) errors.push(`${at}: must be one of ${s.enum.join(", ")}`);
    if (s.minLength !== undefined && v.length < s.minLength) errors.push(`${at}: must not be empty`);
    if (s.minItems !== undefined && v.length < s.minItems) errors.push(`${at}: must have at least ${s.minItems} items`);
    if (s.type === "array" && s.items) v.forEach((x, i) => walk(s.items, x, `${path}[${i}]`));
    if (s.type === "object") {
      for (const k of s.required || []) {
        if (!(k in v)) errors.push(`${path ? path + "." : ""}${k}: is required`);
      }
      for (const k of Object.keys(v)) {
        const sub = s.properties && s.properties[k];
        if (sub) walk(sub, v[k], path ? `${path}.${k}` : k);
        else if (s.additionalProperties === false) errors.push(`${at}: unknown property ${k}`);
      }
    }
  };
  walk(schema, value, "");
  return errors;
}
