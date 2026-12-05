import {Component, EventEmitter, Input, Output} from "@angular/core";
import {ControlContainer, NgForm} from "@angular/forms";
import type {ConnectionProtocol, ModuleParams, ModuleSchema, ObjectParamSpec} from "./etl.types";
import type {EtlHelp} from "./etl.help";
import type {EtlWorkflow, LoaderList} from "./etl.workflow";

/**
 * The "parameter configuration" side panel of the modules step: the options of the selected
 * extractor, transformer and loader. The three option blocks stay hidden until etl.dom shows the
 * one matching the selected canvas block (by element id).
 */
@Component({
  selector: "etl-options",
  templateUrl: "./etl-options.component.html",
  viewProviders: [{provide: ControlContainer, useExisting: NgForm}]
})
export class EtlOptionsComponent {
  @Input() workflow: EtlWorkflow;
  @Input() hints: EtlHelp;
  @Input() protocols: ConnectionProtocol[];
  @Output() deleteExtractor = new EventEmitter<void>();
  @Output() deleteTransformer = new EventEmitter<void>();
  @Output() deleteLoader = new EventEmitter<void>();
  @Output() addTo = new EventEmitter<LoaderList>();
  @Output() removeLast = new EventEmitter<LoaderList>();

  readonly lists: LoaderList[] = ["classes", "indexes"];

  get extractorModule(): ModuleParams | undefined {
    const type = this.workflow.extractorType;
    return type && this.workflow.extractor ? this.workflow.extractor[type] : undefined;
  }

  get transformerType(): string | undefined {
    return this.workflow.transformerType(this.workflow.currentTransformer);
  }

  get transformerModule(): ModuleParams | undefined {
    const type = this.transformerType;
    return type && this.workflow.currentTransformer ? this.workflow.currentTransformer[type] : undefined;
  }

  get loaderModule(): ModuleParams | undefined {
    const type = this.workflow.loaderType;
    return type && this.workflow.loader ? this.workflow.loader[type] : undefined;
  }

  get isOrientDbLoader(): boolean { return this.workflow.loaderType === "orientdb"; }

  schemaOf(catalog: "extractors" | "transformerCatalog" | "loaders", type: string | undefined): ModuleSchema | undefined {
    return type ? this.workflow[catalog][type] : undefined;
  }

  /** The loader's list parameters (classes, indexes) that exist for the selected loader. */
  get loaderLists(): LoaderList[] {
    const schema = this.schemaOf("loaders", this.workflow.loaderType);
    return schema ? this.lists.filter(list => !!schema[list]) : [];
  }

  entrySchema(list: LoaderList): ModuleSchema {
    return (this.schemaOf("loaders", this.workflow.loaderType)![list] as ObjectParamSpec).value;
  }

  entries(list: LoaderList): ModuleParams[] {
    return (this.loaderModule ? this.loaderModule[list] : []) as ModuleParams[];
  }
}
