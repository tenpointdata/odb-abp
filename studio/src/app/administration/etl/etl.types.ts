// Canonical types for the ETL editor: the configuration JSON the OrientDB ETL module
// consumes (see etl/src/main/java/.../etl/http/OETLHandler.java), the parameter schemas the
// editor renders, and the commands sent to the server. Framework-free, so the workflow can be
// unit tested without Angular or jQuery.

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

/** A parameter value as held by the editor; undefined means "not set" and is dropped by JSON.stringify. */
export type ParamValue = JsonValue | undefined;

/** The parameters of one module, e.g. `{separator: ",", columnsOnFirstLine: true}`. */
export interface ModuleParams {
  [param: string]: ParamValue;
}

/**
 * One configured module: a single key, the module type, mapping to its parameters,
 * e.g. `{csv: {...}}`, `{vertex: {...}}`, `{orientdb: {...}}`.
 */
export interface EtlModule {
  [moduleType: string]: ModuleParams;
}

/** let and console transformers are written inside a block transformer: `{block: {let: {...}}}`. */
export interface BlockTransformer {
  block: EtlModule;
}

export type LogLevel = "NONE" | "ERROR" | "INFO" | "DEBUG";

/** The `config` block. Extra keys are user variables the ETL binds into its context. */
export interface EtlRunConfig {
  log: LogLevel;
  maxRetries: number;
  parallel: boolean;
  haltOnError: boolean;
  [variable: string]: ParamValue;
}

export type SourceKind = "jdbc" | "file" | "http";
export type HttpMethod = "GET" | "POST" | "PUT" | "DELETE" | "HEAD" | "OPTIONS" | "TRACE";
export type ConnectionProtocol = "plocal" | "memory";

export interface FileSource {
  file: { path: string; lock: boolean; encoding: string };
}

export interface HttpSource {
  http: { url: string; method: HttpMethod; headers: { [header: string]: string } | undefined };
}

/** A source the editor cannot edit (from a hand-written configuration); kept verbatim. */
export interface OtherSource {
  [kind: string]: ModuleParams;
}

/** A jdbc source has no source block: the jdbc extractor connects by itself. */
export type SourceConfig = FileSource | HttpSource | OtherSource;

/** The whole document saved by "Save Config" and sent by "Run Etl". */
export interface EtlConfiguration {
  config: EtlRunConfig;
  source?: SourceConfig;
  extractor: EtlModule | undefined;
  transformers: Array<EtlModule | BlockTransformer>;
  loader: EtlModule | undefined;
}

// ---- Parameter schemas (what the editor renders for each module type) ----

export interface ValueParamSpec {
  mandatory: boolean;
  value: ParamValue;
  /** The value is chosen from these options (rendered as a select). */
  types?: Array<string | boolean>;
  /** Rendered as a numeric input. */
  number?: boolean;
  /** Rendered as a tag list; the value is a string array. */
  array?: boolean;
  object?: false;
}

/** A list of sub-objects (the orientdb loader's classes and indexes), built one draft at a time. */
export interface ObjectParamSpec {
  mandatory: boolean;
  object: true;
  value: ModuleSchema;
}

export type ParamSpec = ValueParamSpec | ObjectParamSpec;

export interface ModuleSchema {
  [param: string]: ParamSpec;
}

/** Module type → parameter schema, e.g. `{csv: {...}, json: {}}`. */
export interface ModuleCatalog {
  [moduleType: string]: ModuleSchema;
}

/** What step 2 edits about the source; turned into a SourceConfig when moving to step 3. */
export interface SourceForm {
  /**
   * Bound by the template as `sourcePrototype.source.value` / `.types`. Usually a SourceKind;
   * another string only when a loaded configuration has a source the editor keeps verbatim.
   */
  source: { value: string | undefined; types: string[] };
  URLMethod: { value: HttpMethod | undefined; types: HttpMethod[] };
  fileURL: string | undefined;
  headers: { userAgent: string | undefined };
  filePath: string | undefined;
  fileLock: boolean;
  /** Not editable; kept so a loaded configuration's other headers and encoding survive a save. */
  otherHeaders: { [header: string]: string };
  fileEncoding: string;
}

// ---- Server commands and responses ----

export interface EtlSaveCommand {
  migrationConfig: string;
  configName: string;
  outDBName: string;
  protocol: ConnectionProtocol;
}

export interface EtlLaunchCommand {
  jsonConfig: string;
  logLevel: number;
  configName: string;
  outDBName: string;
  protocol: ConnectionProtocol;
}

export interface SavedConfiguration {
  configName: string;
  /** The configuration JSON as a string. */
  config: string;
}

/** Database name → configurations saved in it (etl/list-configs). */
export interface SavedConfigurations {
  [databaseName: string]: SavedConfiguration[];
}

export interface EtlJobInfo {
  cfg: { [key: string]: JsonValue } | undefined;
  status: string | undefined;
  log: string;
  finished?: boolean;
}

export interface EtlJobStatus {
  cfg: { [key: string]: JsonValue };
  status: string;
  log: string;
}

export type EtlStep = 1 | 2 | 3 | "running";
