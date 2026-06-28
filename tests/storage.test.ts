import { LocalStorage } from '../src/storage';
import * as path from 'path';
import * as fs from 'fs';

describe('LocalStorage', () => {
  const dbPath = path.join(__dirname, '.testwright-test.db');
  let storage: LocalStorage;

  beforeEach(() => {
    if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
    storage = new LocalStorage(dbPath);
  });

  afterEach(() => {
    storage.close();
    if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
  });

  test('saveProject and getProject', () => {
    const project = {
      id: 'proj-1',
      name: 'test-project',
      rootPath: '/tmp/test',
      framework: 'jest' as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    storage.saveProject(project);
    const retrieved = storage.getProject('proj-1');
    expect(retrieved).not.toBeNull();
    expect(retrieved!.name).toBe('test-project');
    expect(retrieved!.framework).toBe('jest');
  });

  test('listProjects returns all projects', () => {
    storage.saveProject({
      id: 'p1', name: 'p1', rootPath: '/a', framework: 'jest',
      createdAt: 'now', updatedAt: 'now',
    });
    storage.saveProject({
      id: 'p2', name: 'p2', rootPath: '/b', framework: 'mocha',
      createdAt: 'now', updatedAt: 'now',
    });
    const projects = storage.listProjects();
    expect(projects.length).toBe(2);
  });

  test('deleteProject removes project', () => {
    storage.saveProject({
      id: 'p1', name: 'p1', rootPath: '/a', framework: 'jest',
      createdAt: 'now', updatedAt: 'now',
    });
    storage.deleteProject('p1');
    expect(storage.getProject('p1')).toBeNull();
  });

  test('saveModule and getModule', () => {
    storage.saveProject({
      id: 'proj-1', name: 'test', rootPath: '/tmp', framework: 'jest',
      createdAt: 'now', updatedAt: 'now',
    });
    storage.saveModule({
      id: 'mod-1', projectId: 'proj-1', filePath: '/tmp/test.js',
      fileHash: 'abc123', lastAnalyzedAt: 'now', functions: [],
    });
    const mod = storage.getModule('mod-1');
    expect(mod).not.toBeNull();
    expect(mod!.filePath).toBe('/tmp/test.js');
  });

  test('saveFunction and getFunction', () => {
    storage.saveProject({
      id: 'proj-1', name: 'test', rootPath: '/tmp', framework: 'jest',
      createdAt: 'now', updatedAt: 'now',
    });
    storage.saveModule({
      id: 'mod-1', projectId: 'proj-1', filePath: '/tmp/test.js',
      fileHash: 'abc', lastAnalyzedAt: 'now', functions: [],
    });
    storage.saveFunction({
      id: 'func-1', moduleId: 'mod-1', sourceFilePath: '/tmp/test.js', name: 'add',
      signature: 'add(a,b)', code: 'function add(a,b) { return a+b; }',
      jsdoc: '', lineStart: 1, lineEnd: 3, isExported: true,
      parameters: [], returnType: 'number',
    });
    const func = storage.getFunction('func-1');
    expect(func).not.toBeNull();
    expect(func!.name).toBe('add');
  });

  test('saveTestSuite and getTestSuite', () => {
    storage.saveProject({
      id: 'proj-1', name: 'test', rootPath: '/tmp', framework: 'jest',
      createdAt: 'now', updatedAt: 'now',
    });
    storage.saveModule({
      id: 'mod-1', projectId: 'proj-1', filePath: '/tmp/test.js',
      fileHash: 'abc', lastAnalyzedAt: 'now', functions: [],
    });
    storage.saveFunction({
      id: 'func-1', moduleId: 'mod-1', sourceFilePath: '/tmp/test.js', name: 'add',
      signature: 'add(a,b)', code: '', jsdoc: '',
      lineStart: 1, lineEnd: 3, isExported: true,
      parameters: [], returnType: 'number',
    });
    storage.saveTestSuite({
      id: 'suite-1', functionId: 'func-1', filePath: '/tmp/test.test.js',
      generatedAt: 'now', lastModifiedAt: 'now', status: 'pending',
      testCases: [
        { id: 'tc-1', suiteId: 'suite-1', description: 'test',
          input: [1, 2], expectedOutput: 3, isBoundary: false, orderIndex: 0 },
      ],
    });
    const suite = storage.getTestSuite('func-1');
    expect(suite).not.toBeNull();
    expect(suite!.testCases.length).toBe(1);
    expect(suite!.testCases[0].input).toEqual([1, 2]);
  });

  test('saveCoverageReport and getLatestCoverage', () => {
    storage.saveProject({
      id: 'proj-1', name: 'test', rootPath: '/tmp', framework: 'jest',
      createdAt: 'now', updatedAt: 'now',
    });
    storage.saveCoverageReport({
      id: 'cov-1', projectId: 'proj-1', runAt: 'now',
      linesTotal: 100, linesCovered: 80,
      branchesTotal: 50, branchesCovered: 30,
      functionsTotal: 20, functionsCovered: 15,
      reportJson: '{}',
    });
    const report = storage.getLatestCoverage('proj-1');
    expect(report).not.toBeNull();
    expect(report!.linesCovered).toBe(80);
  });
});
