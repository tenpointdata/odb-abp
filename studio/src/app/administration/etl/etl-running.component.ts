import {Component, EventEmitter, Input, Output} from "@angular/core";
import {ControlContainer, NgForm} from "@angular/forms";
import type {EtlJobInfo, EtlModule, SourceConfig} from "./etl.types";

/** Step 4: the running (or finished) migration's status header and log. */
@Component({
  selector: "etl-running",
  templateUrl: "./etl-running.component.html",
  viewProviders: [{provide: ControlContainer, useExisting: NgForm}]
})
export class EtlRunningComponent {
  @Input() job: EtlJobInfo;
  @Input() source: SourceConfig | undefined;
  @Input() extractor: EtlModule | undefined;
  @Input() jobRunning = false;
  @Output() newMigration = new EventEmitter<void>();
}
