// The ETL editor's state and its step transitions, without Angular or the DOM:
//   1 (start: new, saved or uploaded configuration) → 2 (name, database, source, advanced
//   settings) ⇄ 3 (extractor, transformers, loader) → "running".
// Moving between steps 2 and 3 keeps everything edited; only reset() discards it.
import type {
  ConnectionProtocol, EtlConfiguration, EtlLaunchCommand, EtlModule, EtlRunConfig, EtlSaveCommand,
  EtlStep, ModuleCatalog, ModuleParams, ModuleSchema, ObjectParamSpec, SourceConfig, SourceForm
} from "./etl.types";
import {
  createExtractorCatalog, createLoaderCatalog, createRunConfigSchema, createSourceForm, createTransformerCatalog
} from "./etl.schema";
import {
  buildConfiguration, buildSource, createModule, defaultParams, defaultRunConfig, isModuleComplete,
  missingMandatory, moduleType, normalizeDbName, parseConfiguration, sourceFormFor
} from "./etl.config";
import {buildLaunchCommand, buildSaveCommand, destructiveOptions} from "./etl.commands";

export type LoaderList = "classes" | "indexes";

export class EtlWorkflow {
  readonly runConfigSchema = createRunConfigSchema();
  readonly extractors: ModuleCatalog = createExtractorCatalog();
  readonly transformerCatalog: ModuleCatalog = createTransformerCatalog();
  readonly loaders: ModuleCatalog = createLoaderCatalog();

  step: EtlStep = 1;
  configName: string = "";
  outDBName: string | undefined;
  protocol: ConnectionProtocol = "plocal";
  config: EtlRunConfig = defaultRunConfig();
  sourceForm: SourceForm = createSourceForm();
  /** The source block; undefined means none (a jdbc extractor). Rebuilt from the form on entering step 3. */
  source: SourceConfig | undefined;
  extractor: EtlModule | undefined;
  transformers: EtlModule[] = [];
  currentTransformer: EtlModule | undefined;
  loader: EtlModule | undefined;
  /** The class and index being composed for the orientdb loader's lists. */
  drafts: { classes: ModuleParams | undefined; indexes: ModuleParams | undefined } = {classes: undefined, indexes: undefined};

  get extractorType(): string | undefined {
    return moduleType(this.extractor);
  }

  get loaderType(): string | undefined {
    return moduleType(this.loader);
  }

  /** The type of a transformer in this configuration; undefined for one that is not in it. */
  transformerType(transformer: EtlModule | undefined): string | undefined {
    return transformer && this.transformers.indexOf(transformer) >= 0 ? moduleType(transformer) : undefined;
  }

  // ---- Step transitions ----

  /** Step 1 → 2 with a new configuration. */
  startNew(): void {
    this.step = 2;
  }

  /** Step 1 → 2 with a saved or uploaded configuration. Throws EtlConfigError if it cannot be edited. */
  load(json: string, configName?: string): void {
    const loaded = parseConfiguration(json);
    if (configName !== undefined) this.configName = configName;
    if (loaded.outDBName) this.outDBName = loaded.outDBName;
    this.config = loaded.config;
    this.source = loaded.source;
    this.sourceForm = sourceFormFor(loaded.source);
    this.extractor = loaded.extractor;
    this.transformers = loaded.transformers;
    this.currentTransformer = loaded.transformers[loaded.transformers.length - 1];
    this.loader = loaded.loader;
    this.resetDrafts();
    this.step = 2;
  }

  /** Step 2 → 3: the source block is rebuilt from the form; the modules are kept. */
  editModules(): void {
    this.source = buildSource(this.sourceForm, this.source);
    this.step = 3;
  }

  /** Step 3 → 2, keeping the transformers in the order they were arranged in (old indexes). */
  backToSource(order?: number[]): void {
    if (order) this.reorderTransformers(order);
    this.step = 2;
  }

  /** Discards everything; the caller confirms with the user first. */
  reset(): void {
    const fresh = new EtlWorkflow();
    this.step = 1;
    this.configName = fresh.configName;
    this.outDBName = undefined;
    this.protocol = fresh.protocol;
    this.config = fresh.config;
    this.sourceForm = fresh.sourceForm;
    this.source = undefined;
    this.extractor = undefined;
    this.transformers = [];
    this.currentTransformer = undefined;
    this.loader = undefined;
    this.resetDrafts();
  }

  // ---- Modules ----

  addExtractor(type: string): EtlModule {
    this.extractor = createModule(this.extractors, type);
    return this.extractor;
  }

  removeExtractor(): void {
    this.extractor = undefined;
  }

  addTransformer(type: string): EtlModule {
    const transformer = createModule(this.transformerCatalog, type);
    this.transformers.push(transformer);
    this.currentTransformer = transformer;
    return transformer;
  }

  selectTransformer(index: number): void {
    this.currentTransformer = this.transformers[index];
  }

  /** Removes the selected transformer; returns its index, or -1 if none was selected. */
  removeCurrentTransformer(): number {
    const index = this.currentTransformer ? this.transformers.indexOf(this.currentTransformer) : -1;
    if (index >= 0) this.transformers.splice(index, 1);
    this.currentTransformer = undefined;
    return index;
  }

  /** Applies an arrangement given as the old indexes in their new order; ignores a stale one. */
  reorderTransformers(order: number[]): void {
    const n = this.transformers.length;
    const seen = order.filter((i, at) => i >= 0 && i < n && order.indexOf(i) === at);
    if (order.length !== n || seen.length !== n) return;
    this.transformers = order.map(i => this.transformers[i]);
  }

  addLoader(type: string): EtlModule {
    this.loader = createModule(this.loaders, type);
    this.resetDrafts();
    return this.loader;
  }

  removeLoader(): void {
    this.loader = undefined;
  }

  // ---- The orientdb loader's classes and indexes ----

  private listSchema(list: LoaderList): ModuleSchema {
    return (this.loaders.orientdb[list] as ObjectParamSpec).value;
  }

  private resetDrafts(): void {
    const orientdb = this.loaderType === "orientdb";
    this.drafts = {
      classes: orientdb ? defaultParams(this.listSchema("classes")) : undefined,
      indexes: orientdb ? defaultParams(this.listSchema("indexes")) : undefined
    };
  }

  isDraftComplete(list: LoaderList): boolean {
    const draft = this.drafts[list];
    return !!draft && missingMandatory(this.listSchema(list), draft).length === 0;
  }

  /** Appends the draft class or index to the loader and starts a new draft. */
  addDraft(list: LoaderList): void {
    const draft = this.drafts[list];
    if (!this.loader || !this.loader.orientdb || !draft) return;
    (this.loader.orientdb[list] as ModuleParams[]).push(draft);
    this.drafts[list] = defaultParams(this.listSchema(list));
  }

  removeLast(list: LoaderList): void {
    if (this.loader && this.loader.orientdb) (this.loader.orientdb[list] as ModuleParams[]).pop();
  }

  // ---- Running and saving ----

  /** Whether "Run Etl" is allowed: a target database and complete extractor, transformers and loader. */
  canRun(): boolean {
    if (this.step === 3 && !this.outDBName) return false;
    if (!this.extractor || this.transformers.length === 0 || !this.loader) return false;
    return isModuleComplete(this.extractors, this.extractor)
      && this.transformers.every(t => isModuleComplete(this.transformerCatalog, t))
      && isModuleComplete(this.loaders, this.loader);
  }

  /**
   * The configuration as it is saved or run. Normalizes the database name, adds an orientdb
   * loader when there is none (saving needs one), and points the loader at the database.
   */
  prepare(): EtlConfiguration {
    this.outDBName = normalizeDbName(this.outDBName || "");
    if (!this.loader) this.addLoader("orientdb");
    if (this.loader.orientdb) this.loader.orientdb.dbURL = this.outDBName;
    return buildConfiguration({
      config: this.config, source: this.source, extractor: this.extractor,
      transformers: this.transformers, loader: this.loader
    });
  }

  saveCommand(): EtlSaveCommand {
    const configuration = this.prepare();
    return buildSaveCommand({configuration, configName: this.configName, outDBName: this.outDBName, protocol: this.protocol});
  }

  /** The etl/job command; the caller has confirmed destructiveWarnings() with the user. */
  launchCommand(): EtlLaunchCommand {
    const configuration = this.prepare();
    this.step = "running";
    return buildLaunchCommand({configuration, configName: this.configName, outDBName: this.outDBName, protocol: this.protocol});
  }

  destructiveWarnings(): string[] {
    return destructiveOptions(this.loader, normalizeDbName(this.outDBName || ""));
  }
}
