import {
  CompletionItem,
  CompletionItemKind,
  InsertTextFormat,
  Position,
} from "vscode-languageserver/node";
import { TextDocument } from "vscode-languageserver-textdocument";
import { SymbolTable } from "./symbolTable";

export class CompletionProvider {
  private symbolTable: SymbolTable;

  constructor(symbolTable: SymbolTable) {
    this.symbolTable = symbolTable;
  }

  public getCompletions(
    document: TextDocument,
    position: Position
  ): CompletionItem[] {
    const completions: CompletionItem[] = [];
    const symbols = this.symbolTable.getAllSymbols();

    for (const symbol of symbols) {
      completions.push({
        label: symbol.name,
        kind: CompletionItemKind.Function,
      });
    }

    const keywords = ["class", "rule", "end", "token"];
    for (const keyword of keywords) {
      completions.push({
        label: keyword,
        kind: CompletionItemKind.Keyword,
      });
    }

    return completions;
  }
}
