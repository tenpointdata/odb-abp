import {AfterViewChecked, Component, ElementRef, NgZone, OnDestroy, ViewChild} from "@angular/core";
import {downgradeComponent} from "@angular/upgrade/static";
import {EtlService} from "../../core/services";
import {NotificationService} from "../../core/services/notification.service";
import {AgentService} from "../../core/services/agent.service";
import {ObjectKeysPipe} from "../../core/pipes";
import type {
  ConnectionProtocol, EtlJobInfo, EtlModule, EtlRunConfig, EtlStep, ModuleCatalog, ModuleParams,
  ModuleSchema, SavedConfigurations, SourceConfig, SourceForm
} from "./etl.types";
import {CONNECTION_PROTOCOLS} from "./etl.schema";
import {ETL_HELP} from "./etl.help";
import {EtlConfigError} from "./etl.config";
import {applyJobStatus, describeError, emptyJob, parseJobStatus, parseSavedConfigurations} from "./etl.commands";
import {EtlWorkflow, LoaderList} from "./etl.workflow";
import * as view from "./etl.dom";

declare const angular: angular.IAngularStatic;

const STATUS_POLL_MS = 3000;

/**
 * The Studio ETL editor. State and step transitions live in EtlWorkflow, the module schemas in
 * etl.schema, the configuration format in etl.config, server commands in etl.commands and every
 * DOM/jQuery touch in etl.dom. This class binds them to etl.component.html; the members below
 * keep the names that template uses.
 */
@Component({
  selector: 'etl',
  templateUrl: "./etl.component.html",
  styles: [
    '.dropdown-menu-center {max-width: 400px; max-height: 350px; width: 100%; height: auto; overflow: auto; left: 50%; right: auto; transform: translate(-50%, 0);}']
})
class EtlComponent implements AfterViewChecked, OnDestroy {

  @ViewChild('stepSwitch') switchRef: ElementRef;

  readonly workflow = new EtlWorkflow();
  readonly hints = ETL_HELP;
  readonly protocols: ConnectionProtocol[] = CONNECTION_PROTOCOLS;

  // Step 1: saved configurations by database, and an uploaded file's text.
  configsInfo: SavedConfigurations = {};
  oldConfig: string | undefined;
  importReady = false;

  // Running step
  job: EtlJobInfo = emptyJob();
  jobRunning = false;

  /** Whether the step-3 canvases have been drawn since the step was entered. */
  private blocksRendered = false;
  private statusTimer: number | undefined;
  private destroyed = false;

  constructor(private agentService: AgentService, private etlService: EtlService, private notification: NotificationService,
              private zone: NgZone, public objectKeys: ObjectKeysPipe) {
    this.initDatabase2Configs();
  }

  // ---- Template bindings onto the workflow ----

  get configPrototype(): { config: ModuleSchema } { return this.workflow.runConfigSchema; }
  get extractorPrototype(): ModuleCatalog { return this.workflow.extractors; }
  get transformerPrototype(): ModuleCatalog { return this.workflow.transformerCatalog; }
  get loaderPrototype(): ModuleCatalog { return this.workflow.loaders; }
  get sourcePrototype(): SourceForm { return this.workflow.sourceForm; }

  get configName(): string { return this.workflow.configName; }
  set configName(name: string) { this.workflow.configName = name; }
  get outDBName(): string | undefined { return this.workflow.outDBName; }
  set outDBName(name: string | undefined) { this.workflow.outDBName = name; }
  get connectionProtocol(): ConnectionProtocol { return this.workflow.protocol; }
  set connectionProtocol(protocol: ConnectionProtocol) { this.workflow.protocol = protocol; }

  get config(): EtlRunConfig { return this.workflow.config; }
  get source(): SourceConfig | undefined { return this.workflow.source; }
  get extractor(): EtlModule | undefined { return this.workflow.extractor; }
  get extractorType(): string | undefined { return this.workflow.extractorType; }
  get transformers(): EtlModule[] { return this.workflow.transformers; }
  get currentTransformer(): EtlModule | undefined { return this.workflow.currentTransformer; }
  get loader(): EtlModule | undefined { return this.workflow.loader; }
  get loaderType(): string | undefined { return this.workflow.loaderType; }
  /** The class and index drafts; the template binds them as this[lParameter]. */
  get classes(): ModuleParams | undefined { return this.workflow.drafts.classes; }
  get indexes(): ModuleParams | undefined { return this.workflow.drafts.indexes; }

  get ready(): boolean { return this.workflow.canRun(); }
  get classReady(): boolean { return this.workflow.isDraftComplete("classes"); }
  get indexReady(): boolean { return this.workflow.isDraftComplete("indexes"); }

  /** Readiness is derived from the state on every check; kept because the template calls it. */
  readyForExecution(): void {}
  subReadyForExecution(): void {}

  getStep(): EtlStep {
    return this.workflow.step;
  }

  getTransformerType(transformer: EtlModule | undefined): string | undefined {
    return this.workflow.transformerType(transformer);
  }

  separeCaps(name: string): string {
    return name.split(/(?=[A-Z])/).join(" ");
  }

  configsFound(): boolean {
    return Object.keys(this.configsInfo).length > 0;
  }

  // ---- Steps ----

  setStep(step: EtlStep, fromStepThree = false): void {
    view.closePopovers();
    view.enablePopovers();
    if (fromStepThree) {
      this.leaveModules(); // applies the dragged transformer order
      this.workflow.backToSource();
      return;
    }
    if (step === 1) this.initDatabase2Configs();
    if (step === 2) this.workflow.startNew();
    else this.workflow.step = step;
    this.blocksRendered = false;
  }

  goToEditModules(): void {
    view.closePopovers();
    this.workflow.editModules();
    this.blocksRendered = false;
  }

  /** "Home" and "New Migration": discards the configuration after confirmation (the template passes 1, 3 or 4). */
  reset(fromStep: number): void {
    if (!confirm('Every progress in this step will be lost.\nProceed anyway?')) return;
    if (fromStep === 3) this.leaveModules();
    this.workflow.reset();
    this.oldConfig = undefined;
    this.importReady = false;
    this.setStep(1);
  }

  loadConfigFromDB(json: string, configName: string): void {
    this.oldConfig = json;
    this.openConfiguration(json, configName);
  }

  /** "Open" for an uploaded file. */
  oldConfigInit(json: string | undefined): void {
    if (json !== undefined) this.openConfiguration(json);
  }

  previewFile(): void {
    view.watchConfigFile(text => this.zone.run(() => {
      this.oldConfig = text;
      this.importReady = true;
    }));
  }

  private openConfiguration(json: string, configName?: string): void {
    try {
      this.workflow.load(json, configName);
      this.blocksRendered = false;
    } catch (e) {
      const message = e instanceof EtlConfigError ? e.message : describeError(e, "The configuration could not be loaded.");
      this.notification.push({content: message, error: true, autoHide: true});
    }
  }

  // ---- Modules (step 3) ----

  extractorInit(type: string): void {
    this.workflow.addExtractor(type);
    view.showExtractorBlock(type);
    this.refreshPlaceholders();
    view.showPanel("extractor", false);
  }

  deleteExtractor(): void {
    this.workflow.removeExtractor();
    view.hideExtractorBlock();
    this.refreshPlaceholders();
    view.showPanel("placeholder", false);
  }

  selectExtractor(): void {
    view.showPanel("extractor", true);
  }

  transformerInit(type: string): void {
    this.syncTransformerOrder();
    this.workflow.addTransformer(type);
    this.renderTransformers();
    view.showPanel("transformer", false);
  }

  selectTransformer(index: number): void {
    this.zone.run(() => this.workflow.selectTransformer(index));
    view.showPanel("transformer", true);
  }

  deleteTransformer(): void {
    this.syncTransformerOrder();
    this.workflow.removeCurrentTransformer();
    this.renderTransformers();
    view.showPanel("placeholder", false);
  }

  loaderInit(type: string): void {
    this.workflow.addLoader(type);
    view.showLoaderBlock(type);
    this.refreshPlaceholders();
    view.showPanel("loader", false);
  }

  deleteLoader(): void {
    this.workflow.removeLoader();
    view.hideLoaderBlock();
    this.refreshPlaceholders();
    view.showPanel("placeholder", false);
  }

  selectLoader(): void {
    view.showPanel("loader", true);
  }

  loaderAddTo(list: LoaderList): void {
    this.workflow.addDraft(list);
  }

  loaderDeleteLast(list: LoaderList): void {
    this.workflow.removeLast(list);
  }

  ngAfterViewChecked(): void {
    view.enablePopovers();
    if (this.workflow.step === 3 && !this.blocksRendered && document.querySelector("#transformerList")) {
      this.blocksRendered = true;
      this.renderBlocks();
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    if (this.statusTimer !== undefined) window.clearTimeout(this.statusTimer);
    if (this.workflow.step === 3) view.disableSorting();
  }

  /** Draws every module block from the state when step 3 is (re)entered. */
  private renderBlocks(): void {
    if (this.workflow.extractorType) view.showExtractorBlock(this.workflow.extractorType);
    this.renderTransformers();
    if (this.workflow.loaderType) view.showLoaderBlock(this.workflow.loaderType);
    view.showPanel("placeholder", false);
    view.enableSorting();
  }

  private renderTransformers(): void {
    const types = this.workflow.transformers.map(t => this.workflow.transformerType(t));
    view.renderTransformers(types, index => this.selectTransformer(index));
    this.refreshPlaceholders();
  }

  private refreshPlaceholders(): void {
    view.updatePlaceholders({
      extractor: !!this.workflow.extractor,
      transformers: this.workflow.transformers.length > 0,
      loader: !!this.workflow.loader
    });
  }

  /** Applies a drag-and-drop arrangement, then redraws so canvas indexes match the configuration. */
  private syncTransformerOrder(): void {
    const order = view.transformerOrder();
    if (order) this.workflow.reorderTransformers(order);
  }

  private leaveModules(): void {
    this.syncTransformerOrder();
    view.disableSorting();
    this.blocksRendered = false;
  }

  // ---- Save and run ----

  saveConfiguration(): void {
    this.syncTransformerOrder();
    const hadLoader = !!this.workflow.loader;
    const command = this.workflow.saveCommand();
    if (!hadLoader) {
      // Saving adds an orientdb loader when there is none.
      view.showLoaderBlock("orientdb");
      this.refreshPlaceholders();
    }
    this.renderTransformers();
    this.etlService.saveConfiguration(command).then(() => {
      this.notification.push({content: "Configuration correctly saved.", autoHide: true});
    }).catch((error: unknown) => {
      this.notification.push({content: describeError(error, "The configuration could not be saved."), error: true, autoHide: true});
    });
  }

  launch(): void {
    const warnings = this.workflow.destructiveWarnings();
    if (warnings.length > 0 && !confirm(warnings.join("\n") + "\n\nRun the ETL anyway?")) return;

    this.leaveModules();
    const command = this.workflow.launchCommand();
    this.job = emptyJob();
    this.jobRunning = true;
    this.etlService.launch(command).then(() => {
      this.status();
    }).catch(() => {
      this.jobRunning = false;
      alert("Error during migration!");
    });
  }

  status(): void {
    if (!this.jobRunning || this.destroyed) return;
    this.etlService.status().then(data => {
      const status = parseJobStatus(data);
      this.job = applyJobStatus(this.job, status);
      if (!status) this.jobRunning = false;
      view.scrollLogToEnd();
      this.statusTimer = window.setTimeout(() => this.zone.run(() => this.status()), STATUS_POLL_MS);
    }).catch((error: unknown) => {
      this.jobRunning = false;
      this.notification.push({content: describeError(error, "Could not read the ETL status."), error: true, autoHide: true});
    });
  }

  initDatabase2Configs(): void {
    this.etlService.initDatabase2Configs().then(data => {
      this.configsInfo = parseSavedConfigurations(data);
    }).catch(() => {
      alert("Error during configs fetching!");
    });
  }
}


angular.module('etl.component', []).directive(
  `etl`,
  downgradeComponent({component: EtlComponent}));


export {EtlComponent};
