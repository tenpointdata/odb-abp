import {Component, EventEmitter, Input, Output} from "@angular/core";
import {ControlContainer, NgForm} from "@angular/forms";
import type {ModuleParams, ModuleSchema, ParamSpec, ValueParamSpec} from "./etl.types";

/**
 * A list-valued loader parameter (classes or indexes): the created entries, the draft entry's
 * fields, and the remove-last / add actions.
 */
@Component({
  selector: "etl-object-params",
  viewProviders: [{provide: ControlContainer, useExisting: NgForm}],
  template: `
    <button type="button" class="btn btn-trasparent" data-toggle="popover" data-html="true"
            [attr.data-content]="hints[list]"><i class="fa fa-question-circle"></i>
    </button>
    <label>&emsp;{{label}} <b *ngIf="mandatory" style="color:red;">*</b></label>
    <h6 style="color:grey;"><b>Created {{list}}: {{entries.length}}</b>
      <div class="btn-group">
        <button class="btn btn-trasparent btn-md dropdown-toggle" type="button" data-toggle="dropdown" aria-haspopup="true"
                aria-expanded="false" id="show{{list}}"><i class="fa fa-chevron-down"></i>
        </button>
        <div class="dropdown-menu" style="width: 200px">
          <div class="list-group-item" *ngFor="let entry of entries">
            <div *ngFor="let property of keys(entry)"><b>{{property}}:</b> {{entry[property]}} <br></div>
          </div>
        </div>
      </div>
    </h6>

    <div *ngIf="draft">
      <div *ngFor="let field of fields">
        &emsp;&emsp;<etl-param [name]="field" [spec]="fieldSpec(field)" [model]="draft" [hint]="hints[field]"
                               [scope]="list" [labelText]="field"></etl-param>
      </div>
    </div>
    <br><br><br>
    <div class="btn-group-xs">
      &emsp;&emsp;&emsp;
      <button type="button" class="btn btn-xs btn-info" style="border-radius: 40px;" (click)="removeLast.emit()">Remove last</button>
      &emsp;
      <button type="button" class="btn btn-xs btn-info" style="border-radius: 40px;" (click)="add.emit()"
              [disabled]="!ready" [ngClass]="{'btn-danger': ready}">Add to {{list}}</button>
    </div><br>`
})
export class EtlObjectParamsComponent {
  @Input() list: string;
  @Input() mandatory = false;
  /** Schema of one entry. */
  @Input() schema: ModuleSchema;
  /** The entries created so far. */
  @Input() entries: ModuleParams[] = [];
  /** The entry being filled in. */
  @Input() draft: ModuleParams | undefined;
  /** Whether the draft is complete enough to add. */
  @Input() ready = false;
  @Input() hints: { [param: string]: string } = {};
  @Output() removeLast = new EventEmitter<void>();
  @Output() add = new EventEmitter<void>();

  get label(): string { return this.list.toUpperCase(); }
  get fields(): string[] { return Object.keys(this.schema || {}); }

  keys(entry: ModuleParams): string[] { return Object.keys(entry); }

  fieldSpec(field: string): ValueParamSpec {
    return (this.schema as { [param: string]: ParamSpec })[field] as ValueParamSpec;
  }
}
