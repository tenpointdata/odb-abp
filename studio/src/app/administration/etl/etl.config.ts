// The ETL configuration model: module defaults from the schemas, completeness checks, the
// block-transformer wrapping, the source block, and parsing a saved or uploaded configuration
// (the boundary where untrusted JSON becomes typed state). Framework-free.
import type {
  BlockTransformer, EtlConfiguration, EtlModule, EtlRunConfig, JsonValue, LogLevel, ModuleCatalog,
  ModuleParams, ModuleSchema, OtherSource, ParamValue, SourceConfig, SourceForm, SourceKind
} from "./etl.types";
import {
  BLOCK_TRANSFORMER_TYPES, HTTP_METHODS, LOADED_SOURCE_KINDS, LOG_LEVELS, createRunConfigSchema, createSourceForm
} from "./etl.schema";

/** A configuration that cannot be loaded into the editor; the message is shown to the user. */
export class EtlConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EtlConfigError";
    // Keep instanceof working when compiled to ES5.
    Object.setPrototypeOf(this, EtlConfigError.prototype);
  }
}

export function isPlainObject(value: unknown): value is { [key: string]: unknown } {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cloneValue<T extends ParamValue>(value: T): T {
  return value === undefined ? value : JSON.parse(JSON.stringify(value));
}

/** The module type of a configured module: its single key. */
export function moduleType(module: EtlModule | undefined): string | undefined {
  return module ? Object.keys(module)[0] : undefined;
}

/** Default parameter values for a schema; list-of-object parameters start empty. */
export function defaultParams(schema: ModuleSchema): ModuleParams {
  const params: ModuleParams = {};
  for (const name of Object.keys(schema)) {
    const spec = schema[name];
    params[name] = spec.object === true ? [] : cloneValue(spec.value);
  }
  return params;
}

export function createModule(catalog: ModuleCatalog, type: string): EtlModule {
  return {[type]: defaultParams(catalog[type] || {})};
}

export function defaultRunConfig(): EtlRunConfig {
  const params = defaultParams(createRunConfigSchema().config);
  return {
    ...params,
    log: params.log as LogLevel,
    maxRetries: params.maxRetries as number,
    parallel: params.parallel as boolean,
    haltOnError: params.haltOnError as boolean
  };
}

function isMissing(value: ParamValue): boolean {
  return !value || (Array.isArray(value) && value.length === 0);
}

/** Names of mandatory parameters of `schema` that have no value in `params`. */
export function missingMandatory(schema: ModuleSchema | undefined, params: ModuleParams | undefined): string[] {
  if (!schema) return [];
  return Object.keys(schema).filter(name => schema[name].mandatory && isMissing(params ? params[name] : undefined));
}

/** Whether every mandatory parameter of the module is set (unknown module types have none). */
export function isModuleComplete(catalog: ModuleCatalog, module: EtlModule): boolean {
  const type = moduleType(module);
  return type !== undefined && missingMandatory(catalog[type], module[type]).length === 0;
}

export function isBlockTransformer(entry: EtlModule | BlockTransformer): entry is BlockTransformer {
  return Object.keys(entry).length === 1 && isPlainObject(entry.block);
}

/** let and console transformers are written inside a `block` transformer. */
export function wrapBlocks(transformers: EtlModule[]): Array<EtlModule | BlockTransformer> {
  return transformers.map(t => BLOCK_TRANSFORMER_TYPES.indexOf(moduleType(t)) >= 0 ? {block: t} : t);
}

export function unwrapBlocks(transformers: Array<EtlModule | BlockTransformer>): EtlModule[] {
  return transformers.map(t => isBlockTransformer(t) ? t.block : t);
}

/** The database name from a name or a URL such as `plocal:/opt/orientdb/databases/demo`. */
export function normalizeDbName(name: string): string {
  return name.substring(name.lastIndexOf("/") + 1);
}

/**
 * The source block for the form. undefined means "no source block" (jdbc); a kind the editor
 * does not know keeps the `previous` source as it was loaded.
 */
export function buildSource(form: SourceForm, previous?: SourceConfig): SourceConfig | undefined {
  const kind = form.source.value;
  if (kind === "file") {
    return {file: {path: form.filePath, lock: form.fileLock, encoding: form.fileEncoding}};
  }
  if (kind === "http") {
    const headers: { [header: string]: string } = {...form.otherHeaders};
    if (form.headers.userAgent) headers["User-Agent"] = form.headers.userAgent;
    return {
      http: {
        url: form.fileURL,
        method: form.URLMethod.value,
        headers: Object.keys(headers).length > 0 ? headers : undefined
      }
    };
  }
  if (kind === "jdbc" || kind === undefined) return undefined;
  return previous;
}

function stringOr(value: unknown, fallback: string | undefined): string | undefined {
  return typeof value === "string" ? value : fallback;
}

/** The step-2 form for a loaded source block (none means jdbc). */
export function sourceFormFor(source: SourceConfig | undefined): SourceForm {
  const form = createSourceForm();
  if (!source) {
    form.source.value = "jdbc";
    return form;
  }
  const kind = Object.keys(source)[0];
  const params: { [key: string]: unknown } = (source as OtherSource)[kind];
  form.source.value = kind;
  form.source.types = LOADED_SOURCE_KINDS.indexOf(kind as SourceKind) >= 0 ? LOADED_SOURCE_KINDS.slice() : [...LOADED_SOURCE_KINDS, kind];
  if (kind === "http") {
    const method = stringOr(params.method, undefined);
    form.URLMethod.value = HTTP_METHODS.find(m => m === method);
    form.fileURL = stringOr(params.url, undefined);
    const headers = isPlainObject(params.headers) ? params.headers : {};
    for (const name of Object.keys(headers)) {
      const value = headers[name];
      if (typeof value !== "string") continue;
      if (name === "User-Agent") form.headers.userAgent = value;
      else form.otherHeaders[name] = value;
    }
  }
  if (kind === "file") {
    form.filePath = stringOr(params.path, undefined);
    form.fileLock = params.lock === true || params.lock === "true";
    form.fileEncoding = stringOr(params.encoding, form.fileEncoding);
  }
  return form;
}

/** Assembles the configuration document; key order matches what Studio has always written. */
export function buildConfiguration(parts: {
  config: EtlRunConfig; source: SourceConfig | undefined; extractor: EtlModule | undefined;
  transformers: EtlModule[]; loader: EtlModule | undefined;
}): EtlConfiguration {
  const {config, source, extractor, loader} = parts;
  const transformers = wrapBlocks(parts.transformers);
  return source ? {config, source, extractor, transformers, loader} : {config, extractor, transformers, loader};
}

// ---- Parsing (the boundary for saved and uploaded configurations) ----

/** A parsed configuration, ready for the editor: blocks unwrapped, defaults applied. */
export interface LoadedConfiguration {
  config: EtlRunConfig;
  source: SourceConfig | undefined;
  extractor: EtlModule | undefined;
  transformers: EtlModule[];
  loader: EtlModule | undefined;
  /** The target database name taken from the orientdb loader's dbURL, if any. */
  outDBName: string | undefined;
}

function asModule(value: unknown, where: string): EtlModule {
  if (!isPlainObject(value)) throw new EtlConfigError(`${where} must be an object such as {"csv": {...}}.`);
  const keys = Object.keys(value);
  if (keys.length !== 1 || !isPlainObject(value[keys[0]])) {
    throw new EtlConfigError(`${where} must have exactly one module type with an object of parameters; found ${keys.length ? keys.join(", ") : "none"}.`);
  }
  return value as EtlModule;
}

function optionalModule(root: { [key: string]: unknown }, key: string): EtlModule | undefined {
  return root[key] === undefined || root[key] === null ? undefined : asModule(root[key], `"${key}"`);
}

function parseRunConfig(value: unknown): EtlRunConfig {
  const config = defaultRunConfig();
  if (value === undefined || value === null) return config;
  if (!isPlainObject(value)) throw new EtlConfigError(`"config" must be an object.`);
  for (const key of Object.keys(value)) config[key] = value[key] as JsonValue;
  const level = typeof config.log === "string" ? config.log.toUpperCase() : config.log;
  const known = LOG_LEVELS.find(l => l === level);
  if (!known) throw new EtlConfigError(`"config.log" must be one of ${LOG_LEVELS.join(", ")}; found ${JSON.stringify(config.log)}.`);
  config.log = known;
  return config;
}

/**
 * Parses a configuration saved by Studio or written by hand. Throws EtlConfigError with a
 * message for the user when it cannot be edited here.
 */
export function parseConfiguration(json: string): LoadedConfiguration {
  let root: unknown;
  try {
    root = JSON.parse(json);
  } catch (e) {
    throw new EtlConfigError(`The configuration is not valid JSON: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (!isPlainObject(root)) throw new EtlConfigError("The configuration must be a JSON object.");

  const rawTransformers = root.transformers === undefined || root.transformers === null ? [] : root.transformers;
  if (!Array.isArray(rawTransformers)) throw new EtlConfigError(`"transformers" must be an array.`);
  const transformers = unwrapBlocks(rawTransformers.map((t, i) => {
    const module = asModule(t, `Transformer ${i + 1}`);
    return module.block ? {block: asModule(module.block, `The block in transformer ${i + 1}`)} : module;
  }));

  const loader = optionalModule(root, "loader");
  let outDBName: string | undefined;
  if (loader && loader.orientdb) {
    const orientdb = loader.orientdb;
    // The editor lists and appends to these; Studio has always written them.
    if (!Array.isArray(orientdb.classes)) orientdb.classes = [];
    if (!Array.isArray(orientdb.indexes)) orientdb.indexes = [];
    if (typeof orientdb.dbURL === "string" && orientdb.dbURL) outDBName = normalizeDbName(orientdb.dbURL);
  }

  return {
    config: parseRunConfig(root.config),
    source: optionalModule(root, "source") as SourceConfig | undefined,
    extractor: optionalModule(root, "extractor"),
    transformers,
    loader,
    outDBName
  };
}
