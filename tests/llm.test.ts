import { LLMClient } from '../src/llm';
import { getDefaultConfig } from '../src/config';
import { FunctionInfo } from '../src/types';

describe('LLMClient', () => {
  const config = { ...getDefaultConfig(), llmProvider: 'mock' as const };
  const client = new LLMClient(config);

  const mockFunc: FunctionInfo = {
    id: 'func-1',
    moduleId: 'mod-1',
    sourceFilePath: '/project/src/math.ts',
    name: 'add',
    signature: 'add(a: number, b: number): number',
    code: 'function add(a, b) { return a + b; }',
    jsdoc: '/** Adds two numbers */',
    lineStart: 1,
    lineEnd: 3,
    isExported: true,
    parameters: [
      { name: 'a', type: 'number', optional: false },
      { name: 'b', type: 'number', optional: false },
    ],
    returnType: 'number',
  };

  test('generateMockTestCases returns test cases for function with params', () => {
    const cases = client.generateMockTestCases(mockFunc);
    expect(cases.length).toBeGreaterThanOrEqual(3);
    expect(cases[0].description).toContain('add');
    expect(cases[0].input.length).toBe(2);
    expect(cases[0].isBoundary).toBe(false);
  });

  test('generateMockTestCases includes boundary cases', () => {
    const cases = client.generateMockTestCases(mockFunc);
    const boundaryCases = cases.filter(tc => tc.isBoundary);
    expect(boundaryCases.length).toBeGreaterThanOrEqual(1);
  });

  test('generateTestCases falls back to mock when no API key', async () => {
    const cases = await client.generateTestCases(mockFunc);
    expect(cases.length).toBeGreaterThanOrEqual(3);
  });

  test('generateMockTestCases handles function with no params', () => {
    const noParamFunc: FunctionInfo = {
      ...mockFunc,
      name: 'getAnswer',
      signature: 'getAnswer(): number',
      code: 'function getAnswer() { return 42; }',
      parameters: [],
    };
    const cases = client.generateMockTestCases(noParamFunc);
    expect(cases.length).toBeGreaterThanOrEqual(2);
    expect(cases[0].input).toEqual([]);
  });
});
