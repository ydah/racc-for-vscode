import { describe, it, expect } from "vitest";
import { RaccParser } from "./parser";

describe("RaccParser", () => {
  describe("nested module class declaration", () => {
    it("should not report undefined symbol for nested module class names", () => {
      const parser = new RaccParser();
      const input = `class SystemRDL::Parser::GeneratedParser
token
  BOOLEAN

rule
  root
    : expression

  expression
    : BOOLEAN
`;
      parser.parse(input);
      const diagnostics = parser.getDiagnostics();

      const nestedModuleWarnings = diagnostics.filter(
        (d) =>
          d.message.includes("GeneratedParser") ||
          d.message.includes("SystemRDL") ||
          d.message.includes("Parser")
      );
      expect(nestedModuleWarnings).toHaveLength(0);
    });

    it("should not report undefined symbol for simple class name", () => {
      const parser = new RaccParser();
      const input = `class MyParser
token
  NUMBER

rule
  expr
    : NUMBER
`;
      parser.parse(input);
      const diagnostics = parser.getDiagnostics();

      const classNameWarnings = diagnostics.filter((d) =>
        d.message.includes("MyParser")
      );
      expect(classNameWarnings).toHaveLength(0);
    });
  });

  describe("token declarations", () => {
    it("should recognize declared tokens and not report them as undefined", () => {
      const parser = new RaccParser();
      const input = `class Parser
token
  BOOLEAN
  NUMBER

rule
  literal
    : BOOLEAN
    | NUMBER
`;
      parser.parse(input);
      const diagnostics = parser.getDiagnostics();

      expect(diagnostics).toHaveLength(0);
    });


  });

  describe("rule definitions", () => {
    it("should recognize defined rules and not report them as undefined", () => {
      const parser = new RaccParser();
      const input = `class Parser
rule
  root
    : expression

  expression
    : literal

  literal
    : 'test'
`;
      parser.parse(input);
      const diagnostics = parser.getDiagnostics();

      expect(diagnostics).toHaveLength(0);
    });
  });
});
