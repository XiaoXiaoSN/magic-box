export type BoxScalar = string | number | boolean | null;

export type BoxData = BoxScalar | readonly BoxData[] | BoxDataObject;

export interface BoxDataObject {
  readonly [field: string]: BoxData;
}

export type ParameterValue = Exclude<BoxScalar, null>;

type ParameterSettings<Value extends ParameterValue> = {
  label: string;
  required?: boolean;
  default?: Value;
};

export type ParameterDefinition =
  | (ParameterSettings<string> & { kind: 'text' })
  | (ParameterSettings<number> & { kind: 'number'; min?: number; max?: number })
  | (ParameterSettings<boolean> & { kind: 'boolean' })
  | (ParameterSettings<string> & {
      kind: 'select';
      options: readonly { value: string; label: string }[];
    });

/** Path segments are literal object keys, starting at a result's data object. */
export type FieldPath = readonly [string, ...string[]];

export type TemplateBlock =
  | { kind: 'text'; field: FieldPath }
  | { kind: 'code'; field: FieldPath; language?: string }
  | { kind: 'keyValue'; rows: readonly { label: string; field: FieldPath }[] }
  | {
      kind: 'table';
      rows: FieldPath;
      columns: readonly { label: string; field: FieldPath }[];
    };

export interface BoxTemplate {
  id: string;
  blocks: readonly TemplateBlock[];
}

export interface BoxRunContext {
  /** Fixed Unix time in milliseconds for this run. */
  readonly now: number;
  readonly locale: 'en' | 'tw';
  readonly timezoneMode: 'fixed' | 'system';
  /** Offset from UTC in hours at `now`. */
  readonly timezoneOffset: number;
}

export type BoxParameters = Readonly<Partial<Record<string, ParameterValue>>>;

export interface BoxRunRequest<Params extends BoxParameters = BoxParameters> {
  readonly input: string;
  readonly params: Readonly<Params>;
  readonly context: BoxRunContext;
}

export interface BoxResult {
  title: string;
  plaintextOutput: string;
  templateId: string;
  data: BoxDataObject;
}

export interface BoxTestCase {
  name: string;
  request: BoxRunRequest;
  expected: readonly BoxResult[];
}

export interface BoxManifest {
  apiVersion: 1;
  id: string;
  version: string;
  name: string;
  description: string;
  category: string;
  runtime: 'js' | 'ts' | 'wasm';
  entry: string;
  directive: string;
  aliases?: readonly string[];
  exampleInput: string;
  parameters: Readonly<Record<string, ParameterDefinition>>;
  templates: readonly BoxTemplate[];
  tests: readonly BoxTestCase[];
}

export interface BoxDefinition<Params extends BoxParameters = BoxParameters> {
  run(request: BoxRunRequest<Params>): readonly BoxResult[];
}

export function defineBox<Params extends BoxParameters>(
  definition: BoxDefinition<Params>,
): BoxDefinition<Params> {
  return definition;
}
