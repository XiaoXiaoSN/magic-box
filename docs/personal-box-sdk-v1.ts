// SDK v1 設計稿。先看檔案下半部的 base32Manifest 和 personalBase32。
// manifest 可由網頁表單、套件 JSON 或 TS 建立。只有 run 裡的程式會執行。

// 每個參數有預設值，或標成必填。宿主在執行前完成解析與驗證。
type InitialValue<V> = { default: V; required?: false } | { required: true; default?: never };
type Param = { label: string; directive?: string } & (
  | ({ type: 'text'; maxLength?: number } & InitialValue<string>)
  | ({ type: 'number'; min?: number; max?: number } & InitialValue<number>)
  | ({ type: 'boolean' } & InitialValue<boolean>)
  | ({ type: 'select'; choices: readonly string[] } & InitialValue<string>)
);
type Params = Readonly<Record<string, Param>>;
type ParamValue<P extends Param> =
  P extends { type: 'select'; choices: readonly (infer V extends string)[] } ? V :
  P extends { type: 'boolean' } ? boolean :
  P extends { type: 'number' } ? number : string;

// 這些是 v1 卡片能渲染的資料形狀。table 的每列與 columns 等寬。
interface FieldValues {
  text: string;
  number: number;
  pairs: readonly { label: string; value: string }[];
  rows: readonly (readonly string[])[];
}
type Fields = Readonly<Record<string, keyof FieldValues>>;
type FieldOf<F extends Fields, T extends keyof FieldValues> = {
  [K in keyof F]: F[K] extends T ? K : never
}[keyof F] & string;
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
  fields: F, blocks: readonly TemplateBlock<NoInfer<F>>[],
): Template<F> {
  return { fields, blocks };
}
type Templates = Readonly<Record<string, TemplateShape>>;
interface TemplateShape {
  fields: Fields;
  blocks: readonly { type: 'text' | 'code' | 'keyValue' | 'table'; field: string }[];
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
export function defineManifest<const P extends Params, const T extends Templates,
  const M extends Manifest<P, T>>(manifest: M & { params: P; templates: T }): M {
  return manifest;
}

type AnyManifest = Manifest<Params, Templates>;
type DataFor<F extends Fields> = { [K in keyof F]: FieldValues[F[K]] };
type Payload<M extends AnyManifest, K extends Id<M['cards']>> =
  M['cards'][K] extends { templateId: infer T extends Id<M['templates']> }
    ? { data: DataFor<M['templates'][T]['fields']> } : { data?: never };
type Instance = { key?: string; title?: string };
export type BoxResult<M extends AnyManifest> = {
  [K in Id<M['cards']>]:
    | ({ status: 'ok'; card: K; plaintextOutput: string } & Instance & Payload<M, K>)
    | ({ status: 'error'; card: K; message: string } & Instance);
}[Id<M['cards']>];

// JS 與 WASM 共用 request/result 的 JSON。box 是 JS/TS SDK 本地的建構捷徑。
export interface RunRequest<M extends AnyManifest> {
  input: string;
  operation: M['operations'][number]['id'];
  params: { readonly [K in keyof M['params']]: ParamValue<M['params'][K]> };
  context: { now: number; locale: string; timezone: string; timezoneOffset: number; preview: boolean };
}
// card 指向 manifest 的卡片定義。同一 operation 多次回傳同一 card 時，
// 每個實例須有不同 key。title 可依內容覆寫；tag、kind、expand 由卡片定義繼承。
interface ResultBuilder<M extends AnyManifest> {
  result<K extends Id<M['cards']>>(card: K, plaintextOutput: string, ...options:
    Payload<M, NoInfer<K>> extends { data: unknown }
      ? [options: Instance & Payload<M, NoInfer<K>>]
      : [options?: Instance & Payload<M, NoInfer<K>>]
  ): BoxResult<M>;
  error(card: Id<M['cards']>, message: string, options?: Instance): BoxResult<M>;
}
export interface BoxModule<M extends AnyManifest> {
  run(request: RunRequest<M>, box: ResultBuilder<M>):
    readonly BoxResult<M>[] | Promise<readonly BoxResult<M>[]>;
}

// 作者端範例。my- 前綴讓這個個人 Box 可以與內建 Base32 同時安裝。
// 套件只保存一次 manifest；安裝器讀 JSON，編輯器用同一份資料產生型別。
export const base32Manifest = defineManifest({
  apiVersion: 1, version: '1.0.0', runtime: 'ts', entry: 'main.ts',
  id: 'my-base32', name: '我的 Base32', description: '將文字編碼為 Base32，或把 Base32 解回文字。',
  tag: '#', kind: 'Encode', defaultInput: 'hello\n::my-base32',
  input: { allowBlank: false, maxCodeUnits: 100_000 },
  operations: [
    { id: 'encode', label: '編碼', directive: 'my-base32', aliases: ['my-base32encode'] },
    { id: 'decode', label: '解碼', directive: 'my-base32decode' },
  ],
  params: {},
  templates: {},
  cards: {
    encoded: { title: 'Base32 (Encode)', view: 'text', expand: false },
    decoded: { title: 'Base32 (Decode)', view: 'text', expand: false },
  },
});

// 代表作者模組內的編解碼實作，簽名對應現有 Base32BoxSource 的 helper。
declare function base32Encode(input: string): string;
declare function base32Decode(input: string): Uint8Array;
declare function decodeUtf8Strict(bytes: Uint8Array): string | null;
declare function formatBinaryFallback(bytes: Uint8Array): string;

export const personalBase32: BoxModule<typeof base32Manifest> = {
  run({ operation, input }, box) {
    if (operation === 'encode') return [box.result('encoded', base32Encode(input))];
    try {
      const bytes = base32Decode(input);
      return [box.result('decoded', decodeUtf8Strict(bytes) ?? formatBinaryFallback(bytes))];
    } catch (error) {
      return [box.error('decoded', error instanceof Error ? error.message : '無效的 Base32')];
    }
  },
};

// 自訂範本的例子。程式碼區塊綁定 body，複製文字由腳本獨立指定。
const detail = defineTemplate({ length: 'number', body: 'text' }, [
  { type: 'text', label: '輸出長度', field: 'length' },
  { type: 'code', language: 'plaintext', field: 'body' },
]);
export const detailManifest = defineManifest({
  ...base32Manifest, id: 'my-base32-detail', name: 'Base32 編碼詳情',
  defaultInput: 'hello\n::my-base32detail',
  operations: [{ id: 'encode', label: '編碼', directive: 'my-base32detail' }],
  params: { padding: { label: '保留等號填充', type: 'boolean', default: true, directive: 'my-base32detail-padding' } },
  templates: { detail },
  cards: { encoded: { title: 'Base32 編碼詳情', view: 'template', templateId: 'detail' } },
});
export const personalBase32Detail: BoxModule<typeof detailManifest> = {
  run({ input, params }, box) {
    const padded = base32Encode(input);
    const output = params.padding ? padded : padded.replace(/=+$/, '');
    return [box.result('encoded', output, { data: { length: output.length, body: output } })];
  },
};

// 宿主串接規則
// 1. 只註冊已啟用工具的 manifest。用主指令與 aliases 建立 canHandle 和自動完成。
//    一次輸入依 manifest 順序執行所有命中的 operation，別名去重。只有參數時不啟動。
//    本次指令值優先於表單值，其次取 manifest 預設值；有衝突的同次覆寫回報診斷。
// 2. 框架的長度單位沿用 JS 字串的 UTF-16 code unit；只用 trim 判斷空白。
//    個人工具依 allowBlank/maxCodeUnits 篩選，SDK 和宿主再各自遵守平台總額度。
// 3. 專用 runner 驗證結果，再由宿主轉為內部 Box。text → default；code 帶 language。
//    使用自訂範本時，宿主保留結構化 data，供卡片和展開視窗共用。
//    現有 BoxOptions 只能容納 string/boolean，不能作為這條資料通道。
// 4. 結果識別採工具 ID、operation、card 與實例 key；宿主另以 runId 檢查時效。
//    預設 tag/kind 從工具繼承，expand 預設開啟；錯誤使用宿主診斷樣式及 message。
//    某一 operation 失敗只影響該 operation。複製與貼回取 plaintextOutput，
//    選取狀態、剪貼簿、取消、來源追蹤與私密標記皆由宿主掌管。
