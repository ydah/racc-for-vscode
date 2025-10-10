import {
  createConnection,
  TextDocuments,
  ProposedFeatures,
  InitializeParams,
  DidChangeConfigurationNotification,
  TextDocumentSyncKind,
  InitializeResult,
  Location,
  DefinitionParams,
  ReferenceParams,
  DocumentSymbolParams,
  CompletionParams,
  CompletionItem,
  HoverParams,
  Hover,
} from "vscode-languageserver/node";

import { TextDocument } from "vscode-languageserver-textdocument";
import { RaccParser } from "./parser";
import { SymbolTable } from "./symbolTable";
import { CompletionProvider } from "./completion";
import { HoverProvider } from "./hover";

const connection = createConnection(ProposedFeatures.all);
const documents: TextDocuments<TextDocument> = new TextDocuments(TextDocument);
const symbolTables = new Map<string, SymbolTable>();

let hasConfigurationCapability = false;
let hasWorkspaceFolderCapability = false;

connection.onInitialize((params: InitializeParams) => {
  const capabilities = params.capabilities;
  hasConfigurationCapability = !!(
    capabilities.workspace && !!capabilities.workspace.configuration
  );
  hasWorkspaceFolderCapability = !!(
    capabilities.workspace && !!capabilities.workspace.workspaceFolders
  );

  const result: InitializeResult = {
    capabilities: {
      textDocumentSync: TextDocumentSyncKind.Incremental,
      definitionProvider: true,
      referencesProvider: true,
      documentSymbolProvider: true,
      completionProvider: {
        resolveProvider: false,
        triggerCharacters: ["'", '"', ":", " ", "|"],
      },
      hoverProvider: true,
    },
  };

  if (hasWorkspaceFolderCapability) {
    result.capabilities.workspace = {
      workspaceFolders: {
        supported: true,
      },
    };
  }
  return result;
});

connection.onInitialized(() => {
  if (hasConfigurationCapability) {
    connection.client.register(
      DidChangeConfigurationNotification.type,
      undefined
    );
  }
  if (hasWorkspaceFolderCapability) {
    connection.workspace.onDidChangeWorkspaceFolders((_event) => {
      connection.console.log("Workspace folder change event received.");
    });
  }
});

documents.onDidChangeContent((change) => {
  validateTextDocument(change.document);
});

async function validateTextDocument(textDocument: TextDocument): Promise<void> {
  const text = textDocument.getText();
  const uri = textDocument.uri;

  const parser = new RaccParser();
  const symbolTable = parser.parse(text);
  symbolTables.set(uri, symbolTable);

  const diagnostics = parser.getDiagnostics();
  connection.sendDiagnostics({ uri: textDocument.uri, diagnostics });
}

connection.onDefinition((params: DefinitionParams): Location[] | null => {
  const uri = params.textDocument.uri;
  const symbolTable = symbolTables.get(uri);
  if (!symbolTable) return null;

  const document = documents.get(uri);
  if (!document) return null;

  const symbol = symbolTable.getSymbolAtPosition(document, params.position);
  if (!symbol || !symbol.definition) return null;

  return [{ uri: uri, range: symbol.definition.range }];
});

connection.onReferences((params: ReferenceParams): Location[] | null => {
  const uri = params.textDocument.uri;
  const symbolTable = symbolTables.get(uri);
  if (!symbolTable) return null;

  const document = documents.get(uri);
  if (!document) return null;

  const symbol = symbolTable.getSymbolAtPosition(document, params.position);
  if (!symbol) return null;

  const locations: Location[] = [];
  for (const ref of symbol.references) {
    locations.push({ uri: uri, range: ref.range });
  }

  if (params.context.includeDeclaration && symbol.definition) {
    locations.push({ uri: uri, range: symbol.definition.range });
  }

  return locations;
});

connection.onDocumentSymbol((params: DocumentSymbolParams) => {
  const uri = params.textDocument.uri;
  const symbolTable = symbolTables.get(uri);
  if (!symbolTable) return null;

  const document = documents.get(uri);
  if (!document) return null;

  return symbolTable.getDocumentSymbols();
});

connection.onHover((params: HoverParams): Hover | null => {
  const uri = params.textDocument.uri;
  const symbolTable = symbolTables.get(uri);
  if (!symbolTable) return null;

  const document = documents.get(uri);
  if (!document) return null;

  const hoverProvider = new HoverProvider(symbolTable);
  return hoverProvider.getHover(document, params.position);
});

connection.onCompletion((params: CompletionParams): CompletionItem[] => {
  const uri = params.textDocument.uri;
  const symbolTable = symbolTables.get(uri);
  if (!symbolTable) return [];

  const document = documents.get(uri);
  if (!document) return [];

  const completionProvider = new CompletionProvider(symbolTable);
  return completionProvider.getCompletions(document, params.position);
});

documents.listen(connection);
connection.listen();
