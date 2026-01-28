import {
  Diagnostic,
  DiagnosticSeverity,
  Range,
} from "vscode-languageserver/node";
import { SymbolTable, SymbolType } from "./symbolTable";

interface Token {
  type: string;
  value: string;
  line: number;
  column: number;
  length: number;
}

export class RaccParser {
  private diagnostics: Diagnostic[] = [];
  private symbolTable: SymbolTable = new SymbolTable();
  private tokens: Token[] = [];
  private currentTokenIndex = 0;

  public parse(text: string): SymbolTable {
    this.diagnostics = [];
    this.symbolTable = new SymbolTable();
    this.tokens = this.tokenize(text);
    this.currentTokenIndex = 0;

    this.parseGrammar();
    this.validateSymbols();

    return this.symbolTable;
  }

  public getDiagnostics(): Diagnostic[] {
    return this.diagnostics;
  }

  private tokenize(text: string): Token[] {
    const tokens: Token[] = [];
    const lines = text.split("\n");

    for (let lineNum = 0; lineNum < lines.length; lineNum++) {
      const line = lines[lineNum];
      let column = 0;

      while (column < line.length) {
        if (/\s/.test(line[column])) {
          column++;
          continue;
        }

        if (line[column] === "#") {
          break;
        }

        if (line.substr(column, 2) === "/*") {
          let endColumn = column + 2;
          let endLineNum = lineNum;
          let found = false;

          while (endColumn < line.length - 1) {
            if (line.substr(endColumn, 2) === "*/") {
              endColumn += 2;
              found = true;
              break;
            }
            endColumn++;
          }

          if (found) {
            column = endColumn;
            continue;
          }

          break;
        }

        if (line[column] === '"') {
          let endColumn = column + 1;
          while (endColumn < line.length) {
            if (line[endColumn] === "\\" && endColumn + 1 < line.length) {
              endColumn += 2;
              continue;
            }
            if (line[endColumn] === '"') {
              break;
            }
            endColumn++;
          }
          const length = endColumn - column + 1;
          tokens.push({
            type: "STRING",
            value: line.substr(column, length),
            line: lineNum,
            column: column,
            length: length,
          });
          column = endColumn + 1;
          continue;
        }

        if (line[column] === "'") {
          let endColumn = column + 1;
          while (endColumn < line.length) {
            if (line[endColumn] === "\\" && endColumn + 1 < line.length) {
              endColumn += 2;
              continue;
            }
            if (line[endColumn] === "'") {
              break;
            }
            endColumn++;
          }
          const length = endColumn - column + 1;
          tokens.push({
            type: "STRING",
            value: line.substr(column, length),
            line: lineNum,
            column: column,
            length: length,
          });
          column = endColumn + 1;
          continue;
        }

        if (line.substr(column, 4) === "----") {
          tokens.push({
            type: "SEPARATOR",
            value: "----",
            line: lineNum,
            column: column,
            length: 4,
          });
          column += 4;
          continue;
        }

        const keywordMatch = line
          .substr(column)
          .match(
            /^(class|rule|end|token|convert|prechigh|preclow|left|right|nonassoc|start|options|expect|error_on_expect_mismatch|header|inner|footer|prepare|driver)\b/
          );
        if (keywordMatch) {
          tokens.push({
            type: "KEYWORD",
            value: keywordMatch[0],
            line: lineNum,
            column,
            length: keywordMatch[0].length,
          });
          column += keywordMatch[0].length;
          continue;
        }

        const identifierMatch = line
          .substr(column)
          .match(/^[a-zA-Z_][a-zA-Z0-9_]*/);
        if (identifierMatch) {
          tokens.push({
            type: "IDENTIFIER",
            value: identifierMatch[0],
            line: lineNum,
            column: column,
            length: identifierMatch[0].length,
          });
          column += identifierMatch[0].length;
          continue;
        }

        const operatorMatch = line
          .substr(column)
          .match(/^(::|\||\?|\*|\+|=>|:|[{}()\[\]])/);
        if (operatorMatch) {
          tokens.push({
            type: "OPERATOR",
            value: operatorMatch[0],
            line: lineNum,
            column: column,
            length: operatorMatch[0].length,
          });
          column += operatorMatch[0].length;
          continue;
        }

        column++;
      }
    }
    return tokens;
  }

  private parseGrammar(): void {
    while (this.currentTokenIndex < this.tokens.length) {
      const token = this.currentToken();
      if (!token) break;

      if (token.type === "SEPARATOR") {
        this.skipRubySection();
        continue;
      }

      if (token.type === "KEYWORD" && token.value === "class") {
        this.parseClass();
      } else if (token.type === "KEYWORD" && token.value === "token") {
        this.parseTokenDeclaration();
      } else if (token.type === "KEYWORD" && token.value === "rule") {
        this.parseRuleSection();
      } else if (
        token.type === "IDENTIFIER" &&
        this.peekToken()?.value === ":"
      ) {
        this.parseRuleDefinition();
      } else {
        this.advance();
      }
    }
  }

  private skipRubySection(): void {
    this.advance();

    const token = this.currentToken();
    if (
      token &&
      token.type === "KEYWORD" &&
      (token.value === "header" ||
        token.value === "inner" ||
        token.value === "footer" ||
        token.value === "prepare" ||
        token.value === "driver")
    ) {
      this.advance();
    }

    while (this.currentToken()) {
      let token = this.currentToken();
      if (!token) break;
      if (token.type === "SEPARATOR") {
        break;
      }
      this.advance();
    }
  }

  private parseClass(): void {
    this.advance();

    while (this.currentToken()) {
      const token = this.currentToken();
      if (!token) break;

      if (token.type === "IDENTIFIER") {
        this.advance();
        if (this.currentToken()?.value === "::") {
          this.advance();
          continue;
        }
        break;
      } else {
        break;
      }
    }
  }

  private parseTokenDeclaration(): void {
    this.advance();

    while (this.currentToken()) {
      const token = this.currentToken();
      if (!token) break;

      if (
        token.type === "KEYWORD" ||
        token.type === "SEPARATOR" ||
        (token.type === "IDENTIFIER" && this.peekToken()?.value === ":")
      ) {
        break;
      }

      if (token.type === "IDENTIFIER") {
        const range = this.createRange(token);
        this.symbolTable.addSymbol(token.value, SymbolType.Token, {
          range,
          nameRange: range,
        });
      }

      this.advance();
    }
  }

  private parseRuleSection(): void {
    this.advance();
    while (this.currentToken()) {
      const token = this.currentToken();
      if (!token) break;
      if (token.value !== "end") break;

      if (token.type === "IDENTIFIER" && this.peekToken()?.value === ":") {
        this.parseRuleDefinition();
      } else {
        this.advance();
      }
    }
    this.advance();
  }

  private parseRuleDefinition(): void {
    const nameToken = this.currentToken();
    if (nameToken && nameToken.type === "IDENTIFIER") {
      const range = this.createRange(nameToken);
      this.symbolTable.addSymbol(nameToken.value, SymbolType.Rule, {
        range,
        nameRange: range,
      });
      this.advance();
      this.advance();

      this.parseRuleBody(nameToken.value);
    }
  }

  private parseRuleBody(ruleName: string): void {
    while (this.currentToken()) {
      const token = this.currentToken();
      if (!token) break;

      if (token.type === "OPERATOR" && token.value === "{") {
        this.skipRubyBlock();
        continue;
      }

      if (token.type === "STRING") {
        this.advance();
        continue;
      }

      if (
        (token.type === "IDENTIFIER" && this.peekToken()?.value === ":") ||
        token.value === "end" ||
        (token.value === "|" && this.isStartOfAlternative())
      ) {
        break;
      }

      if (token.value === "|") {
        this.advance();
        continue;
      }

      if (token.type === "IDENTIFIER") {
        const range = this.createRange(token);
        this.symbolTable.addReference(token.value, { range });
      }

      this.advance();
    }
  }

  private isStartOfAlternative(): boolean {
    const current = this.currentToken();
    const next = this.peekToken();

    if (!current || !next) return false;

    return next.line !== current.line;
  }

  private skipRubyBlock(): void {
    let braceDepth = 1;
    this.advance();

    while (this.currentToken() && braceDepth > 0) {
      const token = this.currentToken();
      if (!token) break;
      if (token.value === "{") {
        braceDepth++;
      } else if (token.value === "}") {
        braceDepth--;
      }
      this.advance();
    }
  }

  private validateSymbols(): void {
    const symbols = this.symbolTable.getAllSymbols();
    for (const symbol of symbols) {
      if (symbol.references.length > 0 && !symbol.definition) {
        for (const ref of symbol.references) {
          this.addDiagnostic(
            ref.range,
            `Symbol '${symbol.name}' is not defined.`,
            DiagnosticSeverity.Warning
          );
        }
      }
    }
  }

  private addDiagnostic(
    range: Range,
    message: string,
    severity: DiagnosticSeverity
  ): void {
    this.diagnostics.push({ severity, range, message, source: "racc" });
  }

  private createRange(token: Token): Range {
    return {
      start: { line: token.line, character: token.column },
      end: { line: token.line, character: token.column + token.length },
    };
  }

  private currentToken(): Token | undefined {
    return this.tokens[this.currentTokenIndex];
  }

  private peekToken(): Token | undefined {
    return this.tokens[this.currentTokenIndex + 1];
  }

  private previousToken(): Token | undefined {
    return this.tokens[this.currentTokenIndex - 1];
  }

  private advance(): void {
    if (this.currentTokenIndex < this.tokens.length) {
      this.currentTokenIndex++;
    }
  }
}
