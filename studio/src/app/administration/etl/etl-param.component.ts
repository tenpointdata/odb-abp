import {Component, Input} from "@angular/core";
import {ControlContainer, NgForm} from "@angular/forms";
import type {ModuleParams, ValueParamSpec} from "./etl.types";

/** Splits a camel-case parameter name into upper-case words for its label. */
export function paramLabel(name: string): string {
  return name.split(/(?=[A-Z])/).join(" ").toUpperCase();
}

/**
 * One editable module parameter: help popover, label and the input its schema asks for
 * (select, number, tag list, or text). Joins the enclosing ETL form through its NgForm.
 */
@Component({
  selector: "etl-param",
  viewProviders: [{provide: ControlContainer, useExisting: NgForm}],
  template: `
    <button type="button" class="btn btn-trasparent" data-toggle="popover" data-html="true"
            [attr.data-content]="hint"><i class="fa fa-question-circle"></i>
    </button>
    <label>&emsp;{{label}} <b *ngIf="spec.mandatory" style="color:red;">*</b></label>

    <select *ngIf="spec.types" class="form-control" [name]="fieldName" [(ngModel)]="model[name]">
      <option *ngFor="let type of spec.types" [value]="type">{{type}}</option>
    </select>

    <input *ngIf="!spec.types && spec.number" type="number" min="0" step="1" class="form-control"
           [name]="fieldName" [(ngModel)]="model[name]" placeholder="enter a number"/>

    <tag-input *ngIf="!spec.types && !spec.number && spec.array" [name]="fieldName" [(ngModel)]="model[name]"
               placeholder="new item" secondaryPlaceholder="enter new item" modelAsStrings="true" [separatorKeys]="[188]">
    </tag-input>

    <textarea *ngIf="!spec.types && !spec.number && !spec.array && multiline" rows="2" class="form-control"
              [name]="fieldName" [(ngModel)]="model[name]" placeholder="enter your value" style="resize: vertical"></textarea>

    <input *ngIf="!spec.types && !spec.number && !spec.array && !multiline" type="text" class="form-control"
           [name]="fieldName" [(ngModel)]="model[name]" placeholder="enter your value"/>`
})
export class EtlParamComponent {
  @Input() name: string;
  @Input() spec: ValueParamSpec;
  @Input() model: ModuleParams;
  @Input() hint: string;
  /** Prefix that keeps form control names unique across modules. */
  @Input() scope = "param";
  /** Free-text values get a textarea (transformer code, commands). */
  @Input() multiline = false;
  /** Overrides the default upper-cased words label. */
  @Input() labelText: string | undefined;

  get label(): string { return this.labelText || paramLabel(this.name); }
  get fieldName(): string { return this.scope + "-" + this.name; }
}
