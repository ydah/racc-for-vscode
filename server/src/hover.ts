import { Hover, MarkupKind, Position } from "vscode-languageserver/node";
import { TextDocument } from "vscode-languageserver-textdocument";
import { SymbolTable } from "./symbolTable";

export class HoverProvider {
  private symbolTable: SymbolTable;

  constructor(symbolTable: SymbolTable) {
    this.symbolTable = symbolTable;
  }

  public getHover(document: TextDocument, position: Position): Hover | null {
    const symbol = this.symbolTable.getSymbolAtPosition(document, position);
    if (!symbol) return null;

    const contents = {
      kind: MarkupKind.Markdown,
      value: [
        `**${symbol.type}**: \`${symbol.name}\``,
        `---`,
        `Defined in this document.`,
      ].join("\n"),
    };

    return { contents };
  }
}
