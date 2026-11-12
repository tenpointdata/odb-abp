import {test} from "node:test";
import assert from "node:assert/strict";
import {EtlWorkflow} from "../../../src/app/administration/etl/etl.workflow";
import {LEGACY_SAVED_CONFIG} from "./fixtures";

/** Drives the editor through the session described in fixtures.ts. */
function legacySession(): EtlWorkflow {
  const wf = new EtlWorkflow();
  wf.startNew();
  wf.configName = "people";
  wf.outDBName = "demo";
  wf.sourceForm.source.value = "file";
  wf.sourceForm.filePath = "/data/people.csv";
  wf.editModules();
  wf.addExtractor("csv");
  wf.addTransformer("vertex");
  wf.addTransformer("let").let.name = "x";
  wf.addLoader("orientdb");
  wf.drafts.classes.name = "Person";
  wf.addDraft("classes");
  return wf;
}

test("a new configuration is generated exactly as the editor before the split wrote it", () => {
  const command = legacySession().saveCommand();
  assert.equal(command.migrationConfig, LEGACY_SAVED_CONFIG);
  assert.deepEqual({...command, migrationConfig: "…"},
    {migrationConfig: "…", configName: "people", outDBName: "demo", protocol: "plocal"});
});

test("a saved configuration round-trips unchanged through load, both steps and save", () => {
  const wf = new EtlWorkflow();
  wf.load(LEGACY_SAVED_CONFIG, "people");
  assert.equal(wf.step, 2);
  assert.equal(wf.outDBName, "demo");
  assert.equal(wf.sourceForm.source.value, "file");
  assert.deepEqual(wf.sourceForm.source.types, ["file", "http"]);
  wf.editModules();
  assert.equal(wf.step, 3);
  assert.equal(wf.saveCommand().migrationConfig, LEGACY_SAVED_CONFIG);
});

test("launch builds the etl/job command and moves to the running step", () => {
  const wf = legacySession();
  wf.config.log = "DEBUG";
  wf.protocol = "memory";
  const command = wf.launchCommand();
  assert.equal(wf.step, "running");
  assert.equal(command.logLevel, 1);
  assert.equal(command.protocol, "memory");
  assert.equal(command.outDBName, "demo");
  assert.equal(JSON.parse(command.jsonConfig).config.log, "DEBUG");
});

test("going back to step 2 and forward again keeps every edit and the dragged order", () => {
  const wf = legacySession();
  const [vertex, letBlock] = wf.transformers;
  wf.config.maxRetries = 3;
  wf.backToSource([1, 0]);
  assert.equal(wf.step, 2);
  assert.deepEqual(wf.transformers, [letBlock, vertex]);
  wf.sourceForm.fileLock = true;
  wf.editModules();
  assert.equal(wf.step, 3);
  assert.equal(wf.extractorType, "csv");
  assert.equal(wf.loaderType, "orientdb");
  assert.equal(wf.config.maxRetries, 3);
  assert.deepEqual(wf.source, {file: {path: "/data/people.csv", lock: true, encoding: "UTF-8"}});
  const saved = JSON.parse(wf.saveCommand().migrationConfig);
  assert.deepEqual(saved.transformers, [{block: {let: {name: "x"}}}, {vertex: {class: "V", skipDuplicates: false}}]);
  // Saving does not leave block wrappers in the editor's state.
  assert.equal(wf.transformerType(wf.transformers[0]), "let");
});

test("a stale or malformed order is ignored", () => {
  const wf = legacySession();
  const before = wf.transformers.slice();
  wf.reorderTransformers([0]);
  wf.reorderTransformers([1, 1]);
  wf.reorderTransformers([0, 5]);
  assert.deepEqual(wf.transformers, before);
});

test("reset discards the configuration and returns to step 1", () => {
  const wf = legacySession();
  wf.reset();
  assert.equal(wf.step, 1);
  assert.equal(wf.extractor, undefined);
  assert.equal(wf.loader, undefined);
  assert.deepEqual(wf.transformers, []);
  assert.equal(wf.outDBName, undefined);
  assert.equal(wf.sourceForm.source.value, undefined);
  assert.deepEqual(wf.sourceForm.source.types, ["jdbc", "file", "http"]);
  assert.equal(wf.config.maxRetries, 10);
});

test("run is enabled only with a database and complete modules", () => {
  const wf = new EtlWorkflow();
  wf.startNew();
  wf.sourceForm.source.value = "jdbc";
  wf.editModules();
  assert.equal(wf.source, undefined);
  wf.addExtractor("jdbc");
  wf.addTransformer("vertex");
  wf.addLoader("log");
  assert.equal(wf.canRun(), false, "no database");
  wf.outDBName = "demo";
  assert.equal(wf.canRun(), false, "jdbc driver, url, password and query are mandatory");
  Object.assign(wf.extractor.jdbc, {driver: "org.h2.Driver", url: "jdbc:h2:mem:x", userPassword: "p", query: "select 1"});
  assert.equal(wf.canRun(), true);
  wf.addTransformer("edge");
  assert.equal(wf.canRun(), false, "edge needs joinFieldName and lookup");
});

test("removing the selected transformer clears the selection", () => {
  const wf = legacySession();
  wf.selectTransformer(0);
  assert.equal(wf.removeCurrentTransformer(), 0);
  assert.equal(wf.transformers.length, 1);
  assert.equal(wf.currentTransformer, undefined);
  assert.equal(wf.removeCurrentTransformer(), -1);
});

test("index drafts need class, type and at least one field", () => {
  const wf = legacySession();
  assert.equal(wf.isDraftComplete("indexes"), false);
  Object.assign(wf.drafts.indexes, {class: "Person", type: "UNIQUE", fields: []});
  assert.equal(wf.isDraftComplete("indexes"), false);
  wf.drafts.indexes.fields = ["id:string"];
  assert.equal(wf.isDraftComplete("indexes"), true);
  wf.addDraft("indexes");
  assert.equal((wf.loader.orientdb.indexes as unknown[]).length, 1);
  assert.equal(wf.isDraftComplete("indexes"), false, "a fresh draft starts");
  wf.removeLast("indexes");
  assert.equal((wf.loader.orientdb.indexes as unknown[]).length, 0);
});

test("saving without a loader adds an orientdb loader pointed at the database", () => {
  const wf = new EtlWorkflow();
  wf.startNew();
  wf.outDBName = "plocal:/opt/orientdb/databases/demo";
  wf.sourceForm.source.value = "jdbc";
  wf.editModules();
  const saved = JSON.parse(wf.saveCommand().migrationConfig);
  assert.equal(wf.outDBName, "demo");
  assert.equal(saved.loader.orientdb.dbURL, "demo");
  assert.equal("source" in saved, false);
});

test("dbAutoDropIfExists is reported for confirmation, also as a select's string value", () => {
  const wf = legacySession();
  assert.deepEqual(wf.destructiveWarnings(), []);
  wf.loader.orientdb.dbAutoDropIfExists = "true";
  assert.equal(wf.destructiveWarnings().length, 1);
  assert.match(wf.destructiveWarnings()[0], /"demo" will be dropped/);
});

test("default arrays are not shared between modules", () => {
  const wf = new EtlWorkflow();
  (wf.addExtractor("csv").csv.columns as string[]).push("a");
  assert.deepEqual(wf.addExtractor("csv").csv.columns, []);
});
