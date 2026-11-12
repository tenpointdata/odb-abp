// What the ETL editor before the split (etl.component.ts at a13262f5) wrote for this session:
// New Configuration "people" → database "demo", file source /data/people.csv → csv extractor
// with defaults, vertex transformer, let transformer named "x", OrientDB loader with one class
// "Person" → Save Config. Derived by hand from that code's initAdvanced, sourceInit,
// extractorInit, transformerInit, loaderInit, loaderAddTo, blockFix and prepareConfiguration;
// undefined values are dropped by JSON.stringify.
export const LEGACY_SAVED_CONFIG =
  '{"config":{"log":"INFO","maxRetries":10,"haltOnError":true,"parallel":false},' +
  '"source":{"file":{"path":"/data/people.csv","lock":false,"encoding":"UTF-8"}},' +
  '"extractor":{"csv":{"separator":",","columnsOnFirstLine":true,"columns":[],"nullValue":"NULL",' +
  '"dateFormat":"yyyy-MM-dd","dateTimeFormat":"yyyy-MM-dd HH:mm","quote":"\\"",' +
  '"ignoreEmptyLines":false,"ignoreMissingColumns":false,"predefinedFormat":"Default"}},' +
  '"transformers":[{"vertex":{"class":"V","skipDuplicates":false}},{"block":{"let":{"name":"x"}}}],' +
  '"loader":{"orientdb":{"dbURL":"demo","dbUser":"admin","dbPassword":"admin","serverUser":"root",' +
  '"serverPassword":"","dbAutoCreate":true,"dbAutoCreateProperties":false,"dbAutoDropIfExists":false,' +
  '"tx":false,"txUseLog":false,"wal":true,"batchCommit":0,"dbType":"graph",' +
  '"classes":[{"name":"Person","clusters":1}],"indexes":[],"useLightweightEdges":false,' +
  '"standardElementConstraints":true}}}';
