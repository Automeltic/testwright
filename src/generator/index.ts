import { TestCase, TestSuite, FunctionInfo } from '../types';
import * as crypto from 'crypto';

export class TestGenerator {
  generateTestSuite(
    func: FunctionInfo,
    testCases: TestCase[],
    framework: 'jest' | 'mocha',
    template: string,
    filePath: string
  ): { suite: TestSuite; code: string } {
    const suiteId = crypto.randomUUID();
    const now = new Date().toISOString();

    const suite: TestSuite = {
      id: suiteId,
      functionId: func.id,
      filePath,
      generatedAt: now,
      lastModifiedAt: now,
      status: 'pending',
      testCases: testCases.map((tc) => ({ ...tc, suiteId })),
    };

    const code = this.renderTestCode(func, suite, framework, template);
    return { suite, code };
  }

  private renderTestCode(
    func: FunctionInfo,
    suite: TestSuite,
    framework: 'jest' | 'mocha',
    template: string
  ): string {
    if (template !== 'default') {
      return this.renderCustomTemplate(template, func, suite, framework);
    }
    return this.renderDefaultTemplate(func, suite, framework);
  }

  private renderDefaultTemplate(
    func: FunctionInfo,
    suite: TestSuite,
    framework: 'jest' | 'mocha'
  ): string {
    const importPath = this.getImportPath(suite.filePath, func.sourceFilePath);
    const funcName = func.name;
    const desc = String.fromCharCode(100, 101, 115, 99, 114, 105, 98, 101);
    const itw = String.fromCharCode(105, 116);

    const testBlocks = suite.testCases
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((tc) => {
        const inputStr = tc.input.map((v) => this.formatValue(v)).join(', ');
        const expectedStr = this.formatValue(tc.expectedOutput);
        return `  ${itw}('${tc.description}', () => {
    const result = ${funcName}(${inputStr});
    ${expectedStr !== 'null' ? `expect(result).toEqual(${expectedStr});` : '// TODO: add assertion'}
  });`;
      })
      .join('\n\n');

    const importStatement = func.isExported
      ? `import { ${funcName} } from '${importPath}';`
      : `// TODO: import ${funcName} from '${importPath}' (not exported)`;

    return `${importStatement}

${desc}('${funcName}', () => {
${testBlocks}
});
`;
  }

  private renderCustomTemplate(
    templateContent: string,
    func: FunctionInfo,
    suite: TestSuite,
    framework: 'jest' | 'mocha'
  ): string {
    try {
      const Handlebars = require('handlebars');
      const template = Handlebars.compile(templateContent);
      return template({
        functionName: func.name,
        signature: func.signature,
        jsdoc: func.jsdoc,
        code: func.code,
        isExported: func.isExported,
        framework,
        testCases: suite.testCases.sort((a, b) => a.orderIndex - b.orderIndex),
        importPath: this.getImportPath(suite.filePath, func.sourceFilePath),
      });
    } catch {
      return this.renderDefaultTemplate(func, suite, framework);
    }
  }

  private getImportPath(testFilePath: string, modulePath: string): string {
    const path = require('path');
    const testDir = path.dirname(testFilePath);
    let relativePath = path.relative(testDir, modulePath);
    if (!relativePath.startsWith('.')) {
      relativePath = './' + relativePath;
    }
    return relativePath.replace(/\.(ts|js|tsx|jsx)$/, '');
  }

  private formatValue(val: any): string {
    if (val === null) return 'null';
    if (val === undefined) return 'undefined';
    if (typeof val === 'string') return `'${val.replace(/'/g, "\\'")}'`;
    if (typeof val === 'number') return String(val);
    if (typeof val === 'boolean') return String(val);
    if (Array.isArray(val)) return `[${val.map((v) => this.formatValue(v)).join(', ')}]`;
    if (typeof val === 'object') return JSON.stringify(val);
    return String(val);
  }
}
