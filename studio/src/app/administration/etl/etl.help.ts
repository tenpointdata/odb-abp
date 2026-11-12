// Help text shown in the ETL editor's popovers, keyed by step and by module parameter name.
// Some entries contain HTML; the popovers render with data-html="true".

export interface EtlHelp {
  configNameHint: string;
  targetDBURLHint: string;
  sourceHint: string;
  extractorHint: string;
  transformerHint: string;
  loaderHint: string;
  executionHint: string;
  advancedHint: string;
  URLHint: string;
  URLMethodHint: string;
  headerHint: string;
  pathHint: string;
  lockHint: string;
  customLabelHint: string;
  extractor: { [param: string]: string };
  transformer: { [param: string]: string };
  loader: { [param: string]: string };
}

export const ETL_HELP: EtlHelp = {
  // Main hints
  configNameHint: "This name will be used to save the configuration you are going to specify. " +
  "In the future you will be able to load the current configuration by this specific name.",
  targetDBURLHint: "This is the database name of the target database for your migration, where your current configuration will be saved.",
  sourceHint: "This is the source on which the etl is applied. You can use different sources, such as an URL, a local file or a JDBC connection.",
  extractorHint: "The extractor manages how the data are handled from the provided source.",
  transformerHint: "The transformer modules are executed in a pipeline and modify the input data.",
  loaderHint: "The loader is the final part of the process. You can use a debug mode or directly persist your data to OrientDB.",
  executionHint: "Etl is running, and its output is displayed here.",
  // Specific hints
  advancedHint: "The ETL module binds all values declared in the config block to the execution context and are accessible to ETL processing.",
  URLHint: "Defines the URL to look to for source data.",
  URLMethodHint: "Defines the HTTP method to use in extracting data.",
  headerHint: "Defines the request headers.",
  pathHint: "Defines the path to the local file.",
  lockHint: "Defines whether to lock the file during the extraction phase.",
  customLabelHint: "Use a custom label if you want to use multiple transformers, to distinguish them clearly.",
  extractor: {
    multiline: "Defines if multiline is supported",
    linefeed: "Defines the linefeed to use in the event of multiline processing",
    separator: "Defines the column separator",
    columnsOnFirstLine: "Defines whether the first line contains column descriptors",
    columns: "Defines an array for names and (optionally) types to write",
    nullValue: "Defines the null value in the file",
    dateFormat: "Defines the format to use in parsing dates from file",
    dateTimeFormat: "Defines the format to use in parsing dates from file",
    quote: "Defines string character delimiter",
    skipFrom: "Defines the line number you want to skip from",
    skipTo: "Defines the line number you want to skip to",
    ignoreEmptyLines: "Defines whether it should ignore empty lines",
    ignoreMissingColumns: "Defines whether it should ignore empty columns",
    predefinedFormat: "Defines the csv format you want to use",
    driver: "Defines the JDBC Driver class",
    url: "Defines the JDBC URL to connect to",
    userName: "Defines the username to use on the source database",
    userPassword: "Defines the user password to use on the source database",
    query: "Defines the query to extract the record you want to import",
    queryCount: "Defines query that returns the count of the fetched record (used to provide a correct progress indication)",
    rootNode: "Defines the root node to extract in the XML, By default, it builds from the root element in the file",
    tagsAsAttribute: "Defines an array of elements, where child elements are considered as attributes of the document and the attribute values as the text within the element"
  },
  transformer: {
    name: "Defines the variable name. The ETL process ignores any values with the $ prefix",
    file: "Defines the path to a file containing the commands you want to execute",
    commands: "Defines an array of commands, as strings, to execute in sequence",
    fieldName: "Defines the document field name to use",
    expression: "Defines the expression you want to evaluate, using OrientDB SQL",
    value: "Defines the value to set. If the value is taken or computed at run-time, use 'expression' instead",
    if: "Condition for the operation to be executed",
    operation: "Defines the operation to execute",
    save: "Defines whether to save the vertex, edge or document right after setting the fields",
    joinFieldName: "Defines the field containing the join value",
    lookup: "Defines the index on which to execute the lookup, or a select query",
    unresolvedLinkAction: "Defines the action to execute in the event that the join hasn't been resolved",
    class: "Defines the class to use",
    skipDuplicates: "Defines whether it skips duplicates",
    direction: "Defines the edge direction",
    targetVertexFields: "Defines the field on which to set the target vertex",
    edgeFields: "Defines the fields to set in the edge",
    language: "Defines the programming language to use",
    code: "Defines the code to execute",
    joinValue: "Defines the value to lookup",
    linkFieldName: "Defines the field containing the link to set",
    linkFieldType: "Defines the link type",
    prefix: "Defines what it writes before the content",
    postfix: "Defines what it writes after the content",
    command: "Defines the command to execute"
  },
  loader: {
    connectionProtocol: "The protocol to use during the migration in order to connect to OrientDB:<br>" +
    "<li><b>plocal</b>: the dabase will run locally in the same JVM of your application.</li>" +
    "<li><b>remote</b>: the database will be accessed via TCP/IP connection.</li>",
    dbURL: "Defines the database URL",
    dbUser: "Defines the user name",
    dbPassword: "Defines the user password",
    serverUser: "Defines the server administrator user name, usually root",
    serverPassword: "Defines the server administrator user password that is provided at server startup",
    dbAutoCreate: "Defines whether it automatically creates the database, in the event that it doesn't exist already",
    dbAutoCreateProperties: "Defines whether it automatically creates properties in the schema",
    dbAutoDropIfExists: "Defines whether it automatically drops the database if exists already",
    tx: "Defines whether it uses transactions",
    txUseLog: "Defines whether it uses log in transactions",
    wal: "Defines whether it uses write ahead logging. disable to achieve better performance",
    batchCommit: "When using tansactions, defines the batch of entries it commits. Helps avoid having one large transaction in memory",
    dbType: "Defines the database type, graph or document",
    cluster: "Defines the cluster in which to store the new record",
    classes: "Defines whether it creates classes, if not defined already in the database",
    indexes: "Defines indexes to use on the ETL process. Before starting, it creates any declared indexes not present in the database. Indexes must have 'type', 'class' and 'fields'",
    useLightweightEdges: "Defines whether it changes the default setting for Lightweight Edges",
    standardElementConstraints: "Defines whether it changes the default setting for TinkerPop Blueprint constraints. Value cannot be null and you cannot use id as a property name",
    name: "Defines the name",
    extends: "Defines the super-class name",
    clusters: "Defines the number of cluster to create under the class",
    metadata: "Defines additional index metadata",
    fields: "Defines an array of fields to index. To specify the field type, use the syntax: field.type, separing the fields with a comma",
    type: "Defines the index type",
    class: "Defines the class name in which to create the index ot the class to use in storing new record"
  }
};
