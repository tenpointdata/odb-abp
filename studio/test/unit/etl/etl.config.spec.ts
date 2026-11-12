import {test} from "node:test";
import assert from "node:assert/strict";
import {
  EtlConfigError, buildSource, normalizeDbName, parseConfiguration, sourceFormFor, unwrapBlocks, wrapBlocks
} from "../../../src/app/administration/etl/etl.config";
import {
  applyJobStatus, describeError, emptyJob, parseJobStatus, parseSavedConfigurations
} from "../../../src/app/administration/etl/etl.commands";
import {EtlWorkflow} from "../../../src/app/administration/etl/etl.workflow";

test("block transformers wrap and unwrap symmetrically", () => {
  const transformers = [{let: {name: "a"}}, {vertex: {class: "V"}}, {console: {commands: ["x"]}}];
  const wrapped = wrapBlocks(transformers);
  assert.deepEqual(wrapped, [{block: {let: {name: "a"}}}, {vertex: {class: "V"}}, {block: {console: {commands: ["x"]}}}]);
  assert.deepEqual(unwrapBlocks(wrapped), transformers);
});

test("database names are taken from URLs", () => {
  assert.equal(normalizeDbName("plocal:/opt/orientdb/databases/demo"), "demo");
  assert.equal(normalizeDbName("demo"), "demo");
});

test("an http source keeps its User-Agent and other headers through the form", () => {
  const source = {http: {url: "https://x/data.json", method: "POST" as const, headers: {"User-Agent": "ua", Accept: "json"}}};
  const form = sourceFormFor(source);
  assert.equal(form.headers.userAgent, "ua");
  assert.equal(form.URLMethod.value, "POST");
  assert.deepEqual(buildSource(form), source);
  form.headers.userAgent = undefined;
  form.otherHeaders = {};
  assert.deepEqual(buildSource(form), {http: {url: "https://x/data.json", method: "POST", headers: undefined}});
});

test("a source the editor does not know is kept verbatim", () => {
  const source = {input: {}};
  const form = sourceFormFor(source);
  assert.equal(form.source.value, "input");
  assert.deepEqual(form.source.types, ["file", "http", "input"]);
  assert.equal(buildSource(form, source), source);
});

test("parsing applies defaults, unwraps blocks and keeps config variables", () => {
  const loaded = parseConfiguration(JSON.stringify({
    config: {log: "debug", customVar: 7},
    transformers: [{block: {let: {name: "x"}}}],
    loader: {orientdb: {dbURL: "remote:localhost/demo"}}
  }));
  assert.deepEqual(loaded.config, {log: "DEBUG", maxRetries: 10, haltOnError: true, parallel: false, customVar: 7});
  assert.deepEqual(loaded.transformers, [{let: {name: "x"}}]);
  assert.equal(loaded.outDBName, "demo");
  assert.deepEqual(loaded.loader.orientdb.classes, []);
  assert.deepEqual(loaded.loader.orientdb.indexes, []);
  assert.equal(loaded.source, undefined);
  assert.equal(loaded.extractor, undefined);
});

test("missing transformers load as an empty list", () => {
  assert.deepEqual(parseConfiguration("{}").transformers, []);
});

test("malformed configurations are rejected with a message", () => {
  const cases: Array<[string, RegExp]> = [
    ["{not json", /not valid JSON/],
    ["[]", /must be a JSON object/],
    ['{"transformers": {}}', /"transformers" must be an array/],
    ['{"extractor": {"csv": {}, "json": {}}}', /exactly one module type.*csv, json/],
    ['{"extractor": {"csv": 1}}', /exactly one module type/],
    ['{"transformers": [{"block": {"a": {}, "b": {}}}]}', /block in transformer 1/],
    ['{"config": {"log": "LOUD"}}', /config\.log/]
  ];
  for (const [json, message] of cases) {
    assert.throws(() => parseConfiguration(json), (e: unknown) => e instanceof EtlConfigError && message.test(e.message), json);
  }
});

test("a configuration that fails to load leaves the editor unchanged", () => {
  const wf = new EtlWorkflow();
  assert.throws(() => wf.load('{"transformers": 3}', "bad"), EtlConfigError);
  assert.equal(wf.step, 1);
  assert.equal(wf.configName, "");
});

test("a jdbc configuration loads with the jdbc source selected", () => {
  const wf = new EtlWorkflow();
  wf.load('{"extractor": {"jdbc": {"driver": "d"}}, "transformers": []}');
  assert.equal(wf.sourceForm.source.value, "jdbc");
  assert.equal(wf.extractorType, "jdbc");
});

test("saved configuration listings are validated", () => {
  assert.deepEqual(parseSavedConfigurations({
    demo: [{configName: "a", config: "{}"}, {configName: 3}, null],
    broken: "x"
  }), {demo: [{configName: "a", config: "{}"}]});
  assert.deepEqual(parseSavedConfigurations(null), {});
});

test("job status polls accumulate the log and finish", () => {
  let job = emptyJob();
  job = applyJobStatus(job, parseJobStatus({jobs: [{cfg: {outDBName: "demo"}, status: "RUNNING", log: "a\n"}]}));
  job = applyJobStatus(job, parseJobStatus({jobs: [{cfg: {outDBName: "demo"}, status: "RUNNING", log: "b\n"}]}));
  assert.equal(job.log, "a\nb\n");
  assert.equal(job.status, "RUNNING");
  job = applyJobStatus(job, parseJobStatus({jobs: []}));
  assert.equal(job.finished, true);
  assert.throws(() => parseJobStatus({}), /etl\/status/);
});

test("request errors are described from Http responses, server errors and Errors", () => {
  assert.equal(describeError({json: () => ({errors: [{content: "no db"}]})}, "x"), "no db");
  assert.equal(describeError({json: () => ({message: "bad"})}, "x"), "bad");
  assert.equal(describeError({json: () => { throw new Error("not json"); }}, "fallback"), "fallback");
  assert.equal(describeError(new Error("boom"), "x"), "boom");
  assert.equal(describeError(undefined, "fallback"), "fallback");
});
