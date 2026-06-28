import { StaticAnalyzer } from '../src/analyzer';
import * as fs from 'fs';
import * as path from 'path';

describe('StaticAnalyzer', () => {
  const analyzer = new StaticAnalyzer();
  const testDir = path.join(__dirname, 'fixtures');

  beforeAll(() => {
    if (!fs.existsSync(testDir)) {
      fs.mkdirSync(testDir, { recursive: true });
    }
  });

  test('analyzeFile returns null for non-existent file', () => {
    const result = analyzer.analyzeFile('/nonexistent/file.ts', 'proj-1');
    expect(result).toBeNull();
  });

  test('analyzeFile parses a simple JS function', () => {
    const filePath = path.join(testDir, 'simple.js');
    fs.writeFileSync(filePath, `
function add(a, b) {
  return a + b;
}
`);
    const result = analyzer.analyzeFile(filePath, 'proj-1');
    expect(result).not.toBeNull();
    expect(result!.functions.length).toBe(1);
    expect(result!.functions[0].name).toBe('add');
    expect(result!.functions[0].parameters.length).toBe(2);
    expect(result!.functions[0].parameters[0].name).toBe('a');
    expect(result!.functions[0].parameters[1].name).toBe('b');
    expect(result!.fileHash).toBeTruthy();
  });

  test('analyzeFile parses exported functions', () => {
    const filePath = path.join(testDir, 'exported.js');
    fs.writeFileSync(filePath, `
export function multiply(x, y) {
  return x * y;
}

function internal() {
  return 42;
}
`);
    const result = analyzer.analyzeFile(filePath, 'proj-2');
    expect(result).not.toBeNull();
    expect(result!.functions.length).toBe(2);

    const multiply = result!.functions.find(f => f.name === 'multiply');
    expect(multiply).toBeDefined();
    expect(multiply!.isExported).toBe(true);

    const internal = result!.functions.find(f => f.name === 'internal');
    expect(internal).toBeDefined();
    expect(internal!.isExported).toBe(false);
  });

  test('analyzeFile parses arrow functions', () => {
    const filePath = path.join(testDir, 'arrow.js');
    fs.writeFileSync(filePath, `
const greet = (name) => {
  return "Hello, " + name;
};
`);
    const result = analyzer.analyzeFile(filePath, 'proj-3');
    expect(result).not.toBeNull();
    expect(result!.functions.length).toBe(1);
    expect(result!.functions[0].name).toBe('greet');
    expect(result!.functions[0].parameters[0].name).toBe('name');
  });

  test('analyzeFile parses TypeScript with type annotations', () => {
    const filePath = path.join(testDir, 'typed.ts');
    fs.writeFileSync(filePath, `
function divide(a: number, b: number): number {
  return a / b;
}
`);
    const result = analyzer.analyzeFile(filePath, 'proj-4');
    expect(result).not.toBeNull();
    expect(result!.functions.length).toBe(1);
    expect(result!.functions[0].name).toBe('divide');
    expect(result!.functions[0].returnType).toContain('number');
  });

  test('analyzeFile extracts JSDoc comments', () => {
    const filePath = path.join(testDir, 'jsdoc.js');
    fs.writeFileSync(filePath, `
/**
 * Adds two numbers together.
 * @param {number} a - First number
 * @param {number} b - Second number
 * @returns {number} The sum
 */
function add(a, b) {
  return a + b;
}
`);
    const result = analyzer.analyzeFile(filePath, 'proj-5');
    expect(result).not.toBeNull();
    expect(result!.functions[0].jsdoc).toContain('Adds two numbers');
    expect(result!.functions[0].jsdoc).toContain('@param');
  });

  test('analyzeFile handles empty file', () => {
    const filePath = path.join(testDir, 'empty.js');
    fs.writeFileSync(filePath, '');
    const result = analyzer.analyzeFile(filePath, 'proj-6');
    expect(result).not.toBeNull();
    expect(result!.functions.length).toBe(0);
  });

  test('getFunctionDependencies extracts imports', () => {
    const deps = analyzer.getFunctionDependencies(`
import { foo } from 'bar';
const baz = require('qux');
`);
    expect(deps).toContain('bar');
    expect(deps).toContain('qux');
  });
});
