// Parameter schemas for every ETL module the editor offers. The key order of each schema is
// the order the editor shows the parameters in and the order they are written to the
// generated configuration, so keep it stable. Each factory returns a fresh copy.
import type {
  ConnectionProtocol, HttpMethod, LogLevel, ModuleCatalog, ModuleSchema, ObjectParamSpec,
  ParamValue, SourceForm, SourceKind, ValueParamSpec
} from "./etl.types";

const opt = (value?: ParamValue): ValueParamSpec => ({mandatory: false, value});
const req = (value?: ParamValue): ValueParamSpec => ({mandatory: true, value});
const flag = (value: boolean): ValueParamSpec => ({mandatory: false, value, types: [true, false]});
const choice = (value: string, types: string[], mandatory = false): ValueParamSpec => ({mandatory, value, types});
const num = (value?: number): ValueParamSpec => ({mandatory: false, value, number: true});
const list = (mandatory = false, value?: string[]): ValueParamSpec => ({mandatory, value, array: true});
const objects = (value: ModuleSchema): ObjectParamSpec => ({mandatory: false, value, object: true});

const UNRESOLVED_LINK_ACTIONS = ["NOTHING", "WARNING", "ERROR", "HALT", "SKIP"];

export const LOG_LEVELS: LogLevel[] = ["NONE", "ERROR", "INFO", "DEBUG"];

/** The numeric level the etl/job endpoint expects for each log level. */
export const LOG_LEVEL_CODES: { [level in LogLevel]: number } = {NONE: 0, DEBUG: 1, INFO: 2, ERROR: 3};

export const SOURCE_KINDS: SourceKind[] = ["jdbc", "file", "http"];

/** A loaded configuration cannot be switched to jdbc: it would drop its source block. */
export const LOADED_SOURCE_KINDS: SourceKind[] = ["file", "http"];

export const HTTP_METHODS: HttpMethod[] = ["GET", "POST", "PUT", "DELETE", "HEAD", "OPTIONS", "TRACE"];

export const CONNECTION_PROTOCOLS: ConnectionProtocol[] = ["plocal", "memory"];

export const EXTRACTOR_TYPES = ["row", "csv", "jdbc", "json", "xml"];
export const TRANSFORMER_TYPES = ["field", "merge", "vertex", "edge", "flow", "link", "log", "let", "code", "console", "command"];
export const LOADER_TYPES = ["log", "orientdb"];

/** Transformers the ETL expects wrapped in a block transformer. */
export const BLOCK_TRANSFORMER_TYPES = ["let", "console"];

/** The `config` block; bound by the template as `configPrototype.config`. */
export function createRunConfigSchema(): { config: ModuleSchema } {
  return {
    config: {
      log: choice("INFO", LOG_LEVELS),
      maxRetries: opt(10),
      haltOnError: opt(true),
      parallel: opt(false)
    }
  };
}

export function createSourceForm(): SourceForm {
  return {
    source: {value: undefined, types: SOURCE_KINDS.slice()},
    URLMethod: {value: undefined, types: HTTP_METHODS.slice()},
    fileURL: undefined,
    headers: {userAgent: undefined},
    filePath: undefined,
    fileLock: false,
    otherHeaders: {},
    fileEncoding: "UTF-8"
  };
}

export function createExtractorCatalog(): ModuleCatalog {
  return {
    row: {
      multiline: flag(true),
      linefeed: opt("\r\n")
    },
    csv: {
      separator: opt(","),
      columnsOnFirstLine: flag(true),
      columns: list(false, []),
      nullValue: opt("NULL"),
      dateFormat: opt("yyyy-MM-dd"),
      dateTimeFormat: opt("yyyy-MM-dd HH:mm"),
      quote: opt('"'),
      skipFrom: num(),
      skipTo: num(),
      ignoreEmptyLines: flag(false),
      ignoreMissingColumns: flag(false),
      predefinedFormat: choice("Default", ["Default", "Excel", "MySQL", "RCF4180", "TDF"])
    },
    jdbc: {
      driver: req(),
      url: req(),
      userName: req("admin"),
      userPassword: req(),
      query: req(),
      queryCount: opt()
    },
    json: {},
    xml: {
      rootNode: opt(),
      tagsAsAttribute: list(false, [])
    }
  };
}

export function createTransformerCatalog(): ModuleCatalog {
  return {
    field: {
      fieldName: opt(),
      expression: req(),
      value: opt(),
      operation: choice("SET", ["SET", "REMOVE"]),
      save: flag(false)
    },
    merge: {
      joinFieldName: req(),
      lookup: req(),
      unresolvedLinkAction: choice("NOTHING", UNRESOLVED_LINK_ACTIONS)
    },
    vertex: {
      class: opt("V"),
      skipDuplicates: flag(false)
    },
    edge: {
      joinFieldName: req(),
      direction: choice("out", ["out", "in"]),
      class: opt("E"),
      lookup: req(),
      targetVertexFields: opt(),
      edgeFields: opt(),
      skipDuplicates: flag(false),
      unresolvedLinkAction: choice("NOTHING", UNRESOLVED_LINK_ACTIONS)
    },
    flow: {
      if: req(),
      operation: choice("skip", ["skip", "halt"], true)
    },
    link: {
      joinFieldName: opt(),
      joinValue: opt(),
      linkFieldName: req(),
      linkFieldType: choice("LINK", ["LINK", "LINKSET", "LINKLIST"], true),
      lookup: req(),
      unresolvedLinkAction: choice("NOTHING", UNRESOLVED_LINK_ACTIONS)
    },
    log: {
      prefix: opt(),
      postfix: opt()
    },
    let: {
      name: req(),
      value: opt(),
      expression: opt()
    },
    code: {
      language: choice("JavaScript", ["JavaScript"]),
      code: req()
    },
    console: {
      file: opt(),
      commands: list()
    },
    command: {
      language: choice("sql", ["sql", "gremlin"]),
      command: req()
    }
  };
}

export function createLoaderCatalog(): ModuleCatalog {
  return {
    log: {},
    orientdb: {
      // dbURL is set from the database name when the configuration is saved or run.
      dbURL: opt(),
      dbUser: opt("admin"),
      dbPassword: opt("admin"),
      serverUser: opt("root"),
      serverPassword: opt(""),
      dbAutoCreate: flag(true),
      dbAutoCreateProperties: flag(false),
      dbAutoDropIfExists: flag(false),
      tx: flag(false),
      txUseLog: flag(false),
      wal: flag(true),
      batchCommit: num(0),
      dbType: choice("graph", ["document", "graph"]),
      class: opt(),
      cluster: opt(),
      classes: objects({
        name: req(),
        extends: opt(),
        clusters: num(1)
      }),
      indexes: objects({
        name: opt(),
        class: req(),
        type: req(),
        fields: list(true),
        metadata: opt()
      }),
      useLightweightEdges: flag(false),
      standardElementConstraints: flag(true)
    }
  };
}
