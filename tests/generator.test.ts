import { TestGenerator } from '../src/generator';
import { FunctionInfo, TestCase } from '../src/types';

describe('TestGenerator', () => {
  const generator = new TestGenerator();

  const mockFunc: FunctionInfo = {
    id: 'func-1',
    moduleId: 'mod-1',
    sourceFilePath: '/project/src/math.ts',
    name: 'add',
    signature: 'add(a: number, b: number): number',
    code: 'function add(a, b) { return a + b; }',
    jsdoc: '',
    lineStart: 1,
    lineEnd: 3,
    isExported: true,
    parameters: [
      { name: 'a', type: 'number', optional: false },
      { name: 'b', type: 'number', optional: false },
    ],
    returnType: 'number',
  };

  const testCases: TestCase[] = [
    {
      id: 'tc-1',
      suiteId: '',
      description: 'should add two positive numbers',
      input: [2, 3],
      expectedOutput: 5,
      isBoundary: false,
      orderIndex: 0,
    },
    {
      id: 'tc-2',
      suiteId: '',
      description: 'should handle negative numbers',
      input: [-1, 1],
      expectedOutput: 0,
      isBoundary: true,
      orderIndex: 1,
    },
  ];

  test('generateTestSuite creates Jest test code', () => {
    const { suite, code } = generator.generateTestSuite(
      mockFunc,
      testCases,
      'jest',
      'default',
      '/project/__tests__/add.test.ts'
    );

    expect(suite.functionId).toBe('func-1');
    expect(suite.status).toBe('pending');
    expect(suite.testCases.length).toBe(2);
    expect(code).toContain("import { add } from '../src/math'");
    expect(code).toContain("describe('add'");
    expect(code).toContain("it('should add two positive numbers'");
    expect(code).toContain('expect(result).toEqual(5)');
  });

  test('generateTestSuite creates Mocha test code', () => {
    const { code } = generator.generateTestSuite(
      mockFunc,
      testCases,
      'mocha',
      'default',
      '/project/__tests__/add.spec.ts'
    );

    expect(code).toContain("describe('add'");
    expect(code).toContain("it('should add two positive numbers'");
  });

  test('generateTestSuite handles non-exported functions', () => {
    const internalFunc = { ...mockFunc, isExported: false };
    const { code } = generator.generateTestSuite(
      internalFunc,
      testCases,
      'jest',
      'default',
      '/project/__tests__/add.test.ts'
    );

    expect(code).toContain('TODO: import');
  });

  test('generateTestSuite formats various value types', () => {
    const mixedCases: TestCase[] = [
      {
        id: 'tc-3',
        suiteId: '',
        description: 'should handle strings',
        input: ['hello', 'world'],
        expectedOutput: 'hello world',
        isBoundary: false,
        orderIndex: 0,
      },
      {
        id: 'tc-4',
        suiteId: '',
        description: 'should handle null',
        input: [null, undefined],
        expectedOutput: null,
        isBoundary: true,
        orderIndex: 1,
      },
      {
        id: 'tc-5',
        suiteId: '',
        description: 'should handle arrays',
        input: [[1, 2], [3, 4]],
        expectedOutput: [1, 2, 3, 4],
        isBoundary: false,
        orderIndex: 2,
      },
    ];

    const { code } = generator.generateTestSuite(
      { ...mockFunc, name: 'concat' },
      mixedCases,
      'jest',
      'default',
      '/project/__tests__/concat.test.ts'
    );

    expect(code).toContain("'hello'");
    expect(code).toContain('null');
    expect(code).toContain('undefined');
    expect(code).toContain('[1, 2]');
  });
});
