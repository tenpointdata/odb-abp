import {Component, Input} from "@angular/core";
import type {ModuleParams, ModuleSchema, ParamSpec, ValueParamSpec} from "./etl.types";

/**
 * The parameter list of one module (extractor, transformer or loader), generated from its schema.
 * Content placed inside the element is shown above the list; object parameters (the loader's
 * classes and indexes) are skipped here and rendered by etl-object-params.
 */
@Component({
  selector: "etl-module-params",
  template: `
    <div *ngIf="module && params">
      <h5 align="center"><b>{{title}}</b></h5><br>
      <div *ngIf="names.length == 0 && !hasContent">
        <br><br><br><h6 align="center" style="color:red;">This module hasn't configurable parameters!</h6>
      </div>
      <ng-content></ng-content>
      <div *ngFor="let name of names">
        <etl-param [name]="name" [spec]="valueSpec(name)" [model]="params" [hint]="hints[name]"
                   [scope]="scope" [multiline]="multiline"></etl-param>
        <br>
      </div>
    </div>`
})
export class EtlModuleParamsComponent {
  /** The module's type, e.g. "csv"; the list is hidden until the module exists. */
  @Input() module: string | undefined;
  @Input() title: string;
  @Input() schema: ModuleSchema | undefined;
  @Input() params: ModuleParams | undefined;
  @Input() hints: { [param: string]: string } = {};
  @Input() scope = "param";
  @Input() multiline = false;
  /** Parameters not rendered here (set elsewhere or managed by the editor). */
  @Input() skip: string[] = [];
  /** Set when projected content stands in for parameters. */
  @Input() hasContent = false;

  get names(): string[] {
    const schema = this.schema || {};
    return Object.keys(schema).filter(name => !schema[name].object && this.skip.indexOf(name) < 0);
  }

  valueSpec(name: string): ValueParamSpec {
    return (this.schema as { [param: string]: ParamSpec })[name] as ValueParamSpec;
  }
}
