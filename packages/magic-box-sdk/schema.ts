import { z } from 'zod';

const id = z
  .string()
  .regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/)
  .refine((s) => !Object.hasOwn(Object.prototype, s) && s !== 'prototype');
const directive = id.refine(
  (s) => s.startsWith('my-') && s === s.toLowerCase(),
  'Expected a lowercase my- directive',
);
const label = z.string().min(1).max(256);
const paramBase = {
  label,
  directive: directive.optional(),
  required: z.boolean().optional(),
};
const param = z.discriminatedUnion('type', [
  z.strictObject({
    ...paramBase,
    type: z.literal('text'),
    default: z.string().optional(),
    maxLength: z.int().nonnegative().optional(),
  }),
  z.strictObject({
    ...paramBase,
    type: z.literal('boolean'),
    default: z.boolean().optional(),
  }),
  z.strictObject({
    ...paramBase,
    type: z.literal('number'),
    default: z.number().optional(),
    min: z.number().optional(),
    max: z.number().optional(),
  }),
  z.strictObject({
    ...paramBase,
    type: z.literal('select'),
    choices: z.array(label).min(1).max(100),
    default: z.string().optional(),
  }),
]);
const block = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('text'),
    field: id,
    label: label.optional(),
  }),
  z.strictObject({
    type: z.literal('code'),
    field: id,
    language: label.optional(),
  }),
  z.strictObject({ type: z.literal('keyValue'), field: id }),
  z.strictObject({
    type: z.literal('table'),
    field: id,
    columns: z.array(label).min(1).max(32),
  }),
]);
const template = z.strictObject({
  fields: z.record(id, z.enum(['text', 'number', 'pairs', 'rows'])),
  blocks: z.array(block).min(1).max(32),
});
const cardBase = {
  title: label,
  tag: label.optional(),
  kind: label.optional(),
  expand: z.boolean().optional(),
};
const card = z.discriminatedUnion('view', [
  z.strictObject({ ...cardBase, view: z.literal('text') }),
  z.strictObject({
    ...cardBase,
    view: z.literal('code'),
    language: label.optional(),
  }),
  z.strictObject({ ...cardBase, view: z.literal('template'), templateId: id }),
]);
const manifest = z.strictObject({
  apiVersion: z.literal(1),
  id,
  version: label,
  runtime: z.enum(['js', 'ts', 'wasm']),
  entry: label,
  name: label,
  description: z.string().max(2000),
  defaultInput: z.string().max(100000),
  tag: label,
  kind: label,
  input: z
    .strictObject({
      allowBlank: z.boolean().optional(),
      maxCodeUnits: z.int().positive().max(100000).optional(),
    })
    .optional(),
  params: z.record(id, param),
  operations: z
    .array(
      z.strictObject({
        id,
        label,
        directive,
        aliases: z.array(directive).optional(),
        valueParam: id.optional(),
      }),
    )
    .min(1)
    .max(32),
  templates: z.record(id, template),
  cards: z.record(id, card),
});
export type PersonalManifest = z.infer<typeof manifest>;
const paramValues = z.record(
  id,
  z.union([z.string(), z.number(), z.boolean()]),
);
export type ParamValues = z.infer<typeof paramValues>;
export type Package = {
  manifest: PersonalManifest;
  source: string;
  params?: ParamValues;
};
export const MAX_PACKAGE_BYTES = 1_000_000;
export function parsePackage(raw: string): Package {
  if (new TextEncoder().encode(raw).length > MAX_PACKAGE_BYTES)
    throw Error('Package exceeds 1 MB');
  const pkg = z
    .strictObject({
      manifest,
      source: z.string().min(1),
      params: paramValues.optional(),
    })
    .parse(JSON.parse(raw));
  const m = pkg.manifest;
  const keys = m.operations.flatMap((op) => [
    op.directive,
    ...(op.aliases ?? []),
  ]);
  for (const [key, p] of Object.entries(m.params)) {
    if (p.directive) keys.push(p.directive);
    if ((p.required === true) === (p.default !== undefined))
      throw Error(`Set a default or require ${key}`);
    if (p.default !== undefined) parseParam(key, p, p.default);
  }
  if (pkg.params) {
    for (const [key, value] of Object.entries(pkg.params)) {
      if (!Object.hasOwn(m.params, key))
        throw Error(`Unknown parameter: ${key}`);
      pkg.params[key] = parseParam(key, m.params[key], value);
    }
  }
  if (
    new Set(keys).size !== keys.length ||
    new Set(m.operations.map((o) => o.id)).size !== m.operations.length
  )
    throw Error('Duplicate directive or operation');
  for (const op of m.operations)
    if (op.valueParam && !Object.hasOwn(m.params, op.valueParam))
      throw Error(`Unknown valueParam ${op.valueParam}`);
  for (const c of Object.values(m.cards))
    if (c.view === 'template' && !Object.hasOwn(m.templates, c.templateId))
      throw Error(`Unknown template ${c.templateId}`);
  for (const t of Object.values(m.templates))
    for (const b of t.blocks) {
      const type = t.fields[b.field];
      if (
        !(b.type === 'text'
          ? type === 'number' || type === 'text'
          : type ===
            ({ code: 'text', keyValue: 'pairs', table: 'rows' } as const)[
              b.type
            ])
      )
        throw Error(`Invalid binding ${b.field}`);
    }
  return pkg;
}
export function parseParam(
  key: string,
  p: z.infer<typeof param>,
  v: unknown,
): string | number | boolean {
  if (p.type === 'boolean') {
    if (v === true || v === 'true') return true;
    if (v === false || v === 'false') return false;
  }
  if (p.type === 'select' && typeof v === 'string' && p.choices.includes(v))
    return v;
  if (
    p.type === 'text' &&
    typeof v === 'string' &&
    v.length <= (p.maxLength ?? 100000)
  )
    return v;
  if (
    p.type === 'number' &&
    (typeof v === 'number' || (typeof v === 'string' && v.trim() !== ''))
  ) {
    const n = Number(v);
    if (
      Number.isFinite(n) &&
      n >= (p.min ?? -Infinity) &&
      n <= (p.max ?? Infinity)
    )
      return n;
  }
  throw Error(`Invalid parameter: ${key}`);
}
const pair = z.strictObject({ label: z.string(), value: z.string() });
const fieldTypes = {
  text: z.string(),
  number: z.number(),
  pairs: z.array(pair).max(1024),
  rows: z.array(z.array(z.string()).max(32)).max(1024),
};
const instance = { card: id, key: id.optional(), title: label.optional() };
const result = z.discriminatedUnion('status', [
  z.strictObject({
    ...instance,
    status: z.literal('ok'),
    plaintextOutput: z.string(),
    data: z
      .record(
        id,
        z.union([
          fieldTypes.text,
          fieldTypes.number,
          fieldTypes.pairs,
          fieldTypes.rows,
        ]),
      )
      .optional(),
  }),
  z.strictObject({
    ...instance,
    status: z.literal('error'),
    message: z.string().min(1),
  }),
]);
export type Result = z.infer<typeof result>;
export function parseResults(m: PersonalManifest, raw: string): Result[] {
  if (typeof raw !== 'string' || raw.length > 262144)
    throw Error('Output exceeds 256 Ki characters');
  const list = z.array(result).max(64).parse(JSON.parse(raw));
  const keys = new Set<string>();
  for (const r of list) {
    const key = JSON.stringify([r.card, r.key]);
    if (keys.has(key)) throw Error('Duplicate result key');
    keys.add(key);
    if (!Object.hasOwn(m.cards, r.card)) throw Error(`Unknown card ${r.card}`);
    const c = m.cards[r.card];
    if (r.status === 'error') continue;
    if (c.view !== 'template') {
      if (r.data !== undefined) throw Error('Unexpected template data');
      continue;
    }
    const t = m.templates[c.templateId];
    if (!r.data || Object.keys(r.data).length !== Object.keys(t.fields).length)
      throw Error(`Invalid data for ${c.templateId}`);
    for (const [field, type] of Object.entries(t.fields))
      if (!fieldTypes[type].safeParse(r.data[field]).success)
        throw Error(`Invalid result field ${field}`);
    for (const b of t.blocks)
      if (
        b.type === 'table' &&
        !(r.data[b.field] as string[][]).every(
          (row) => row.length === b.columns.length,
        )
      )
        throw Error('Invalid table width');
  }
  return list;
}
