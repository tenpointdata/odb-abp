import { downgradeInjectable } from "@angular/upgrade/static";
import { Http } from "@angular/http";
import "rxjs/add/operator/toPromise";

import { API } from "../../../constants";
import { Injectable } from "@angular/core";
import { Headers } from "@angular/http";
import type { EtlLaunchCommand, EtlSaveCommand } from "../../administration/etl/etl.types";
declare var angular: angular.IAngularStatic;

/** Responses are returned unvalidated as `unknown`; callers parse them (see etl.commands). */
@Injectable()
class EtlService {
  constructor(private http: Http) {}

  launch(params: EtlLaunchCommand): Promise<unknown> {
    let url = API + "etl/job";
    return this.http
      .post(url, params, this.getOptions())
      .toPromise()
      .then(data => {
        return data.json();
      });
  }

  status(): Promise<unknown> {
    let url = API + "etl/status";
    return this.http
      .get(url, this.getOptions())
      .toPromise()
      .then(data => {
        return data.json();
      });
  }

  saveConfiguration(params: EtlSaveCommand): Promise<unknown> {
    let url = API + "etl/save-config";
    return this.http
      .post(url, params, this.getOptions())
      .toPromise()
      .then(data => {
        return data.json();
      });
  }

  initDatabase2Configs(): Promise<unknown> {
    let url = API + "etl/list-configs";
    return this.http
      .post(url, null, this.getOptions())
      .toPromise()
      .then(data => {
        return data.json();
      });
  }

  getOptions() {
    let headers = new Headers({
      "Authorization": localStorage.getItem("SimpleAuth")
    });
    return {
      headers: headers
    };
  }
}

angular
  .module("command.services", [])
  .factory(`EtlService`, downgradeInjectable(EtlService));

export { EtlService };
