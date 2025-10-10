import { TextDocument } from "vscode-languageserver-textdocument";
import {
  Position,
  Range,
  DocumentSymbol,
  SymbolKind,
} from "vscode-languageserver/node";

export enum SymbolType {
  Token = "token",
  Rule = "rule",
}

export interface SymbolDefinition {
  range: Range;
  nameRange: Range;
}

export interface SymbolReference {
  range: Range;
}

export interface Symbol {
  name: string;
  type: SymbolType;
  definition?: SymbolDefinition;
  references: SymbolReference[];
}

export class SymbolTable {
  private symbols: Map<string, Symbol> = new Map();

  public addSymbol(name: string, type: SymbolType, definition?: SymbolDefinition): Symbol {
    let symbol = this.symbols.get(name);
    if (!symbol) {
      symbol = { name, type, definition, references: [] };
      this.symbols.set(name, symbol);
    } else if (definition && !symbol.definition) {
      symbol.definition = definition;
      symbol.type = type;
    }
    return symbol;
  }

  public addReference(name: string, reference: SymbolReference): void {
    const symbol = this.symbols.get(name);
    if (symbol) {
      symbol.references.push(reference);
    } else {
      this.symbols.set(name, { name, type: SymbolType.Rule, references: [reference] });
    }
  }

  public getSymbol(name: string): Symbol | undefined {
    return this.symbols.get(name);
  }

  public getSymbolAtPosition(document: TextDocument, position: Position): Symbol | undefined {
    const offset = document.offsetAt(position);
    for (const symbol of this.symbols.values()) {
      if (symbol.definition) {
        const defStart = document.offsetAt(symbol.definition.nameRange.start);
        const defEnd = document.offsetAt(symbol.definition.nameRange.end);
        if (offset >= defStart && offset <= defEnd) {
          return symbol;
        }
      }
      for (const ref of symbol.references) {
        const refStart = document.offsetAt(ref.range.start);
        const refEnd = document.offsetAt(ref.range.end);
        if (offset >= refStart && offset <= refEnd) {
          return this.symbols.get(symbol.name);
        }
      }
    }
    return undefined;
  }

  public getDocumentSymbols(): DocumentSymbol[] {
    const symbols: DocumentSymbol[] = [];
    for (const symbol of this.symbols.values()) {
      if (symbol.definition) {
        symbols.push({
          name: symbol.name,
          kind: symbol.type === SymbolType.Token ? SymbolKind.Constant : SymbolKind.Function,
          range: symbol.definition.range,
          selectionRange: symbol.definition.nameRange,
        });
      }
    }
    return symbols;
  }

  public getAllSymbols(): Symbol[] {
    return Array.from(this.symbols.values());
  }
}
