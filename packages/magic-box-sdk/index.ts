// 每個參數有預設值，或標成必填。宿主在執行前完成解析與驗證。
type InitialValue<V> =
  | { default: V; required?: false }
  | { required: true; default?: never };
type Param = { label: string; directive?: string } & (
  | ({ type: 'text'; maxLength?: number } & InitialValue<string>)
  | ({ type: 'number'; min?: number; max?: number } & InitialValue<number>)
  | ({ type: 'boolean' } & InitialValue<boolean>)
  | ({ type: 'select'; choices: readonly string[] } & InitialValue<string>)
);
type Params = Readonly<Record<string, Param>>;
type ParamValue<P extends Param> = P extends {
  type: 'select';
  choices: readonly (infer V extends string)[];
}
  ? V
  : P extends { type: 'boolean' }
    ? boolean
    : P extends { type: 'number' }
      ? number
      : string;

// 這些是 v1 卡片能渲染的資料形狀。table 的每列與 columns 等寬。
interface FieldValues {
  text: string;
  number: number;
  pairs: readonly { label: string; value: string }[];
  rows: readonly (readonly string[])[];
}
type Fields = Readonly<Record<string, keyof FieldValues>>;
type FieldOf<F extends Fields, T extends keyof FieldValues> = {
  [K in keyof F]: F[K] extends T ? K : never;
}[keyof F] &
  string;
type TemplateBlock<F extends Fields> =
  | { type: 'text'; field: FieldOf<F, 'text' | 'number'>; label?: string }
  | { type: 'code'; field: FieldOf<F, 'text'>; language?: string }
  | { type: 'keyValue'; field: FieldOf<F, 'pairs'> }
  | { type: 'table'; field: FieldOf<F, 'rows'>; columns: readonly string[] };
export interface Template<F extends Fields> {
  fields: F;
  blocks: readonly TemplateBlock<F>[];
}
export function defineTemplate<const F extends Fields>(
  fields: F,
  blocks: readonly TemplateBlock<NoInfer<F>>[],
): Template<F> {
  return { fields, blocks };
}
type Templates = Readonly<Record<string, TemplateShape>>;
interface TemplateShape {
  fields: Fields;
  blocks: readonly {
    type: 'text' | 'code' | 'keyValue' | 'table';
    field: string;
  }[];
}
type Id<T> = keyof T & string;
interface Operation<P extends Params> {
  id: string;
  label: string;
  directive: string;
  aliases?: readonly string[];
  // 例如 ::my-wrap=80 可以同時啟動 wrap 並指定 width。
  valueParam?: Id<P>;
}
type Card<T extends Templates> = {
  title: string;
  tag?: string;
  kind?: string;
  expand?: boolean;
} & (
  | { view: 'text' }
  | { view: 'code'; language?: string }
  | { view: 'template'; templateId: Id<T> }
);
export interface Manifest<P extends Params, T extends Templates> {
  apiVersion: 1;
  id: string;
  version: string;
  runtime: 'js' | 'ts' | 'wasm';
  entry: string;
  name: string;
  description: string;
  defaultInput: string;
  tag: string;
  kind: string;
  input?: { allowBlank?: boolean; maxCodeUnits?: number };
  params: P;
  operations: readonly Operation<NoInfer<P>>[];
  templates: T;
  cards: Readonly<Record<string, Card<NoInfer<T>>>>;
}
// 身分函式供 TS 推導 literal。安裝、匯入和接收結果時仍由宿主做 schema 驗證。
export function defineManifest<
  const P extends Params,
  const T extends Templates,
  const M extends Manifest<P, T>,
>(manifest: M & { params: P; templates: T }): M {
  return manifest;
}

export type AnyManifest = Manifest<Params, Templates>;
type DataFor<F extends Fields> = { [K in keyof F]: FieldValues[F[K]] };
type Payload<
  M extends AnyManifest,
  K extends Id<M['cards']>,
> = M['cards'][K] extends { templateId: infer T extends Id<M['templates']> }
  ? { data: DataFor<M['templates'][T]['fields']> }
  : { data?: never };
type Instance = { key?: string; title?: string };
export type BoxResult<M extends AnyManifest> = {
  [K in Id<M['cards']>]:
    | ({ status: 'ok'; card: K; plaintextOutput: string } & Instance &
        Payload<M, K>)
    | ({ status: 'error'; card: K; message: string } & Instance);
}[Id<M['cards']>];

// JS 與 WASM 共用 request/result 的 JSON。box 是 JS/TS SDK 本地的建構捷徑。
export interface RunRequest<M extends AnyManifest> {
  input: string;
  operation: M['operations'][number]['id'];
  params: { readonly [K in keyof M['params']]: ParamValue<M['params'][K]> };
  context: {
    now: number;
    locale: string;
    timezone: string;
    timezoneOffset: number;
    preview: boolean;
  };
}
// card 指向 manifest 的卡片定義。同一 operation 多次回傳同一 card 時，
// 每個實例須有不同 key。title 可依內容覆寫；tag、kind、expand 由卡片定義繼承。
interface ResultBuilder<M extends AnyManifest> {
  result<K extends Id<M['cards']>>(
    card: K,
    plaintextOutput: string,
    ...options: Payload<M, NoInfer<K>> extends { data: unknown }
      ? [options: Instance & Payload<M, NoInfer<K>>]
      : [options?: Instance & Payload<M, NoInfer<K>>]
  ): BoxResult<M>;
  error(
    card: Id<M['cards']>,
    message: string,
    options?: Instance,
  ): BoxResult<M>;
}
export interface BoxModule<M extends AnyManifest> {
  run(
    request: RunRequest<M>,
    box: ResultBuilder<M>,
  ): readonly BoxResult<M>[] | Promise<readonly BoxResult<M>[]>;
}
