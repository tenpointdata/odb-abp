// The ETL editor's conversation with the server (etl/job, etl/status, etl/save-config,
// etl/list-configs): building the commands it sends and validating what comes back.
// Framework-free.
import type {
  ConnectionProtocol, EtlConfiguration, EtlJobInfo, EtlJobStatus, EtlLaunchCommand, EtlModule,
  EtlSaveCommand, JsonValue, SavedConfigurations
} from "./etl.types";
import {LOG_LEVEL_CODES} from "./etl.schema";
import {isPlainObject} from "./etl.config";

export interface CommandTarget {
  configuration: EtlConfiguration;
  configName: string;
  outDBName: string;
  protocol: ConnectionProtocol;
}

export function buildSaveCommand(target: CommandTarget): EtlSaveCommand {
  return {
    migrationConfig: JSON.stringify(target.configuration),
    configName: target.configName,
    outDBName: target.outDBName,
    protocol: target.protocol
  };
}

export function buildLaunchCommand(target: CommandTarget): EtlLaunchCommand {
  return {
    jsonConfig: JSON.stringify(target.configuration),
    logLevel: LOG_LEVEL_CODES[target.configuration.config.log],
    configName: target.configName,
    outDBName: target.outDBName,
    protocol: target.protocol
  };
}

function isOn(value: unknown): boolean {
  // Select inputs turn booleans into "true"/"false" strings.
  return value === true || value === "true";
}

/** Options in the loader that destroy existing data, described for a confirmation prompt. */
export function destructiveOptions(loader: EtlModule | undefined, outDBName: string): string[] {
  const warnings: string[] = [];
  if (loader && loader.orientdb && isOn(loader.orientdb.dbAutoDropIfExists)) {
    warnings.push(`Db Auto Drop If Exists is on: database "${outDBName}" will be dropped and recreated if it already exists.`);
  }
  return warnings;
}

/** etl/list-configs: keeps the well-formed entries and drops the rest. */
export function parseSavedConfigurations(data: unknown): SavedConfigurations {
  const result: SavedConfigurations = {};
  if (!isPlainObject(data)) return result;
  for (const database of Object.keys(data)) {
    const entries = data[database];
    if (!Array.isArray(entries)) continue;
    result[database] = entries
      .filter(e => isPlainObject(e) && typeof e.configName === "string" && typeof e.config === "string")
      .map(e => ({configName: e.configName as string, config: e.config as string}));
  }
  return result;
}

/**
 * etl/status: the running job, or null when no job is running any more.
 * Throws when the response is not shaped like a status.
 */
export function parseJobStatus(data: unknown): EtlJobStatus | null {
  if (!isPlainObject(data) || !Array.isArray(data.jobs)) {
    throw new Error("Unexpected response from etl/status.");
  }
  if (data.jobs.length === 0) return null;
  const job = data.jobs[0];
  if (!isPlainObject(job)) throw new Error("Unexpected job in etl/status.");
  return {
    cfg: isPlainObject(job.cfg) ? job.cfg as { [key: string]: JsonValue } : {},
    status: typeof job.status === "string" ? job.status : String(job.status),
    log: typeof job.log === "string" ? job.log : ""
  };
}

export function emptyJob(): EtlJobInfo {
  return {cfg: undefined, status: undefined, log: ""};
}

/** Folds one status poll into the job shown on the running step. */
export function applyJobStatus(job: EtlJobInfo, status: EtlJobStatus | null): EtlJobInfo {
  if (!status) return {...job, finished: true};
  return {...job, cfg: status.cfg, status: status.status, log: job.log + status.log};
}

/** A readable message for a failed request (an Angular Http Response, an Error or a string). */
export function describeError(error: unknown, fallback: string): string {
  if (typeof error === "string") return error;
  let body: unknown = error;
  if (isPlainObject(error) && typeof error.json === "function") {
    try {
      body = (error.json as () => unknown)();
    } catch (e) {
      return fallback;
    }
  }
  if (isPlainObject(body)) {
    if (typeof body.message === "string") return body.message;
    const errors = body.errors;
    if (Array.isArray(errors) && isPlainObject(errors[0]) && typeof errors[0].content === "string") return errors[0].content;
  }
  if (error instanceof Error) return error.message;
  return fallback;
}
