import { FunctionInfo, ModuleInfo, ParameterInfo } from '../types';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

const babelParser = require('@babel/parser');
const babelTraverse = require('@babel/traverse').default;

export class StaticAnalyzer {
  analyzeFile(filePath: string, projectId: string): ModuleInfo | null {
    try {
      const absolutePath = path.resolve(filePath);
      if (!fs.existsSync(absolutePath)) {
        return null;
      }

      const code = fs.readFileSync(absolutePath, 'utf-8');
      const fileHash = crypto.createHash('sha256').update(code).digest('hex');

      const ext = path.extname(absolutePath);
      const isTS = ext === '.ts' || ext === '.tsx';

      const ast = babelParser.parse(code, {
        sourceType: 'module',
        plugins: [
          'jsx',
          'optionalChaining',
          'nullishCoalescingOperator',
          isTS ? 'typescript' : 'flow',
          'decorators-legacy',
          'classProperties',
          'dynamicImport',
        ],
      });

      const functions: FunctionInfo[] = [];
      const moduleId = crypto.randomUUID();

      babelTraverse(ast, {
        FunctionDeclaration: (nodePath: any) => {
          const node = nodePath.node;
          if (!node.id) return;

          const funcInfo = this.extractFunctionInfo(node, nodePath, code, moduleId, absolutePath);
          if (funcInfo) {
            funcInfo.isExported = this.isExported(nodePath);
            functions.push(funcInfo);
          }
        },
        ArrowFunctionExpression: (nodePath: any) => {
          const parent = nodePath.parent;
          if (parent.type === 'VariableDeclarator' && parent.id) {
            const node = nodePath.node;
            const funcInfo = this.extractFunctionInfoFromArrow(node, nodePath, code, moduleId, absolutePath, parent.id.name);
            if (funcInfo) {
              funcInfo.isExported = this.isExported(nodePath.parentPath);
              functions.push(funcInfo);
            }
          }
        },
        ExportDefaultDeclaration: (nodePath: any) => {
          const node = nodePath.node;
          if (node.declaration.type === 'FunctionDeclaration' && node.declaration.id) {
            const funcInfo = this.extractFunctionInfo(node.declaration, nodePath.get('declaration'), code, moduleId, absolutePath);
            if (funcInfo) {
              funcInfo.isExported = true;
              functions.push(funcInfo);
            }
          }
        },
      });

      return {
        id: moduleId,
        projectId,
        filePath: absolutePath,
        fileHash,
        lastAnalyzedAt: new Date().toISOString(),
        functions,
      };
    } catch (err: any) {
      throw new Error(`Failed to analyze ${filePath}: ${err.message}`);
    }
  }

  private extractFunctionInfo(
    node: any,
    nodePath: any,
    code: string,
    moduleId: string,
    filePath: string
  ): FunctionInfo | null {
    try {
      const name = node.id.name;
      const lineStart = node.loc.start.line;
      const lineEnd = node.loc.end.line;
      const codeLines = code.split('\n');
      const funcCode = codeLines.slice(lineStart - 1, lineEnd).join('\n');

      const parameters: ParameterInfo[] = (node.params || []).map((p: any) => {
        const paramInfo: ParameterInfo = {
          name: this.getParamName(p),
          type: this.getParamType(p),
          optional: false,
        };
        if (p.optional) paramInfo.optional = true;
        if (p.type === 'AssignmentPattern' && p.right) {
          paramInfo.defaultValue = code.slice(p.right.start, p.right.end);
        }
        return paramInfo;
      });

      const returnType = node.returnType
        ? code.slice(node.returnType.start, node.returnType.end)
        : 'any';

      const jsdoc = this.extractJSDoc(code, lineStart);

      const paramStrs = parameters.map((p) => `${p.name}: ${p.type}`).join(', ');
      const signature = `${name}(${paramStrs}): ${returnType}`;

      return {
        id: crypto.randomUUID(),
        moduleId,
        sourceFilePath: filePath,
        name,
        signature,
        code: funcCode,
        jsdoc,
        lineStart,
        lineEnd,
        isExported: false,
        parameters,
        returnType,
      };
    } catch {
      return null;
    }
  }

  private extractFunctionInfoFromArrow(
    node: any,
    nodePath: any,
    code: string,
    moduleId: string,
    filePath: string,
    name: string
  ): FunctionInfo | null {
    try {
      const lineStart = node.loc.start.line;
      const lineEnd = node.loc.end.line;
      const codeLines = code.split('\n');
      const funcCode = codeLines.slice(lineStart - 1, lineEnd).join('\n');

      const parameters: ParameterInfo[] = (node.params || []).map((p: any) => {
        const paramInfo: ParameterInfo = {
          name: this.getParamName(p),
          type: this.getParamType(p),
          optional: false,
        };
        if (p.optional) paramInfo.optional = true;
        if (p.type === 'AssignmentPattern' && p.right) {
          paramInfo.defaultValue = code.slice(p.right.start, p.right.end);
        }
        return paramInfo;
      });

      const returnType = node.returnType
        ? code.slice(node.returnType.start, node.returnType.end)
        : 'any';

      const jsdoc = this.extractJSDoc(code, lineStart);

      const paramStrs = parameters.map((p) => `${p.name}: ${p.type}`).join(', ');
      const signature = `${name}(${paramStrs}): ${returnType}`;

      return {
        id: crypto.randomUUID(),
        moduleId,
        sourceFilePath: filePath,
        name,
        signature,
        code: funcCode,
        jsdoc,
        lineStart,
        lineEnd,
        isExported: false,
        parameters,
        returnType,
      };
    } catch {
      return null;
    }
  }

  private getParamName(param: any): string {
    if (param.type === 'Identifier') return param.name;
    if (param.type === 'AssignmentPattern') return this.getParamName(param.left);
    if (param.type === 'ObjectPattern') return '{...}';
    if (param.type === 'ArrayPattern') return '[...]';
    if (param.type === 'RestElement') return `...${this.getParamName(param.argument)}`;
    return 'param';
  }

  private getParamType(param: any): string {
    if (param.typeAnnotation) {
      return param.typeAnnotation.typeAnnotation.typeAnnotation || 'any';
    }
    if (param.left?.typeAnnotation) {
      return param.left.typeAnnotation.typeAnnotation.typeAnnotation || 'any';
    }
    return 'any';
  }

  private extractJSDoc(code: string, lineStart: number): string {
    const lines = code.split('\n');
    const comments: string[] = [];
    let lineIdx = lineStart - 2;

    while (lineIdx >= 0) {
      const trimmed = lines[lineIdx]?.trim() || '';
      if (trimmed.startsWith('*') || trimmed.startsWith('/*') || trimmed.startsWith('//')) {
        comments.unshift(lines[lineIdx]);
        if (trimmed.startsWith('/*') || trimmed.startsWith('//')) break;
      } else if (trimmed === '') {
        lineIdx--;
        continue;
      } else {
        break;
      }
      lineIdx--;
    }

    return comments.join('\n');
  }

  private isExported(nodePath: any): boolean {
    const parent = nodePath.parent;
    if (!parent) return false;
    if (parent.type === 'ExportNamedDeclaration') return true;
    if (parent.type === 'ExportDefaultDeclaration') return true;
    if (parent.type === 'VariableDeclarator') {
      const grandParent = nodePath.parentPath?.parent;
      if (grandParent?.type === 'ExportNamedDeclaration') return true;
    }
    if (parent.type === 'AssignmentExpression') {
      const left = parent.left;
      if (left.type === 'MemberExpression' && left.object.name === 'module' && left.property.name === 'exports') return true;
    }
    return false;
  }

  getFunctionDependencies(code: string): string[] {
    const deps: string[] = [];
    const ast = babelParser.parse(code, {
      sourceType: 'module',
      plugins: ['jsx', 'typescript'],
    });

    babelTraverse(ast, {
      ImportDeclaration: (nodePath: any) => {
        deps.push(nodePath.node.source.value);
      },
      CallExpression: (nodePath: any) => {
        if (
          nodePath.node.callee.name === 'require' &&
          nodePath.node.arguments[0]?.type === 'StringLiteral'
        ) {
          deps.push(nodePath.node.arguments[0].value);
        }
      },
    });

    return [...new Set(deps)];
  }
}
