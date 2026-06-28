import {
  ProjectInfo,
  ModuleInfo,
  FunctionInfo,
  TestSuite,
  TestCase,
  CoverageReport,
  TemplateInfo,
} from '../types';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

const Database = require('better-sqlite3');

export class LocalStorage {
  private db: any;
  private dbPath: string;

  constructor(dbPath?: string) {
    this.dbPath = dbPath || path.join(process.cwd(), '.testwright', 'cache.db');
    const dir = path.dirname(this.dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    this.db = new Database(this.dbPath);
    this.initialize();
  }

  private initialize(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        root_path TEXT NOT NULL,
        framework TEXT DEFAULT 'jest',
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS modules (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        file_path TEXT NOT NULL,
        file_hash TEXT NOT NULL,
        last_analyzed_at TEXT,
        UNIQUE(project_id, file_path)
      );

      CREATE TABLE IF NOT EXISTS functions (
        id TEXT PRIMARY KEY,
        module_id TEXT NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        signature TEXT,
        code TEXT,
        jsdoc TEXT,
        line_start INTEGER,
        line_end INTEGER,
        is_exported INTEGER DEFAULT 1,
        UNIQUE(module_id, name)
      );

      CREATE TABLE IF NOT EXISTS test_suites (
        id TEXT PRIMARY KEY,
        function_id TEXT NOT NULL REFERENCES functions(id) ON DELETE CASCADE,
        file_path TEXT,
        generated_at TEXT,
        last_modified_at TEXT,
        status TEXT DEFAULT 'pending',
        UNIQUE(function_id)
      );

      CREATE TABLE IF NOT EXISTS test_cases (
        id TEXT PRIMARY KEY,
        suite_id TEXT NOT NULL REFERENCES test_suites(id) ON DELETE CASCADE,
        description TEXT,
        input TEXT,
        expected_output TEXT,
        is_boundary INTEGER DEFAULT 0,
        order_index INTEGER
      );

      CREATE TABLE IF NOT EXISTS templates (
        id TEXT PRIMARY KEY,
        project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        content TEXT NOT NULL,
        is_default INTEGER DEFAULT 0,
        UNIQUE(project_id, name)
      );

      CREATE TABLE IF NOT EXISTS coverage_reports (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        run_at TEXT,
        lines_total INTEGER DEFAULT 0,
        lines_covered INTEGER DEFAULT 0,
        branches_total INTEGER DEFAULT 0,
        branches_covered INTEGER DEFAULT 0,
        functions_total INTEGER DEFAULT 0,
        functions_covered INTEGER DEFAULT 0,
        report_json TEXT
      );
    `);
  }

  // Project operations
  saveProject(project: ProjectInfo): void {
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO projects (id, name, root_path, framework, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    stmt.run(project.id, project.name, project.rootPath, project.framework, project.createdAt, project.updatedAt);
  }

  getProject(id: string): ProjectInfo | null {
    const row = this.db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
    if (!row) return null;
    return this.rowToProject(row);
  }

  getProjectByRoot(rootPath: string): ProjectInfo | null {
    const row = this.db.prepare('SELECT * FROM projects WHERE root_path = ?').get(rootPath);
    if (!row) return null;
    return this.rowToProject(row);
  }

  listProjects(): ProjectInfo[] {
    const rows = this.db.prepare('SELECT * FROM projects ORDER BY updated_at DESC').all();
    return rows.map((r: any) => this.rowToProject(r));
  }

  deleteProject(id: string): void {
    this.db.prepare('DELETE FROM projects WHERE id = ?').run(id);
  }

  // Module operations
  saveModule(module: ModuleInfo): void {
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO modules (id, project_id, file_path, file_hash, last_analyzed_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    stmt.run(module.id, module.projectId, module.filePath, module.fileHash, module.lastAnalyzedAt);
  }

  getModule(id: string): ModuleInfo | null {
    const row = this.db.prepare('SELECT * FROM modules WHERE id = ?').get(id);
    if (!row) return null;
    return this.rowToModule(row);
  }

  getModuleByPath(projectId: string, filePath: string): ModuleInfo | null {
    const row = this.db.prepare('SELECT * FROM modules WHERE project_id = ? AND file_path = ?').get(projectId, filePath);
    if (!row) return null;
    return this.rowToModule(row);
  }

  listModules(projectId: string): ModuleInfo[] {
    const rows = this.db.prepare('SELECT * FROM modules WHERE project_id = ?').all(projectId);
    return rows.map((r: any) => this.rowToModule(r));
  }

  // Function operations
  saveFunction(func: FunctionInfo): void {
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO functions (id, module_id, name, signature, code, jsdoc, line_start, line_end, is_exported)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(func.id, func.moduleId, func.name, func.signature, func.code, func.jsdoc, func.lineStart, func.lineEnd, func.isExported ? 1 : 0);
  }

  getFunction(id: string): FunctionInfo | null {
    const row = this.db.prepare('SELECT * FROM functions WHERE id = ?').get(id);
    if (!row) return null;
    return this.rowToFunction(row);
  }

  listFunctions(moduleId: string): FunctionInfo[] {
    const rows = this.db.prepare('SELECT * FROM functions WHERE module_id = ?').all(moduleId);
    return rows.map((r: any) => this.rowToFunction(r));
  }

  // Test Suite operations
  saveTestSuite(suite: TestSuite): void {
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO test_suites (id, function_id, file_path, generated_at, last_modified_at, status)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    stmt.run(suite.id, suite.functionId, suite.filePath, suite.generatedAt, suite.lastModifiedAt, suite.status);

    for (const tc of suite.testCases) {
      this.saveTestCase(tc);
    }
  }

  getTestSuite(functionId: string): TestSuite | null {
    const row = this.db.prepare('SELECT * FROM test_suites WHERE function_id = ?').get(functionId);
    if (!row) return null;
    const suite = this.rowToTestSuite(row);
    suite.testCases = this.listTestCases(suite.id);
    return suite;
  }

  // Test Case operations
  private saveTestCase(tc: TestCase): void {
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO test_cases (id, suite_id, description, input, expected_output, is_boundary, order_index)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(tc.id, tc.suiteId, tc.description, JSON.stringify(tc.input), JSON.stringify(tc.expectedOutput), tc.isBoundary ? 1 : 0, tc.orderIndex);
  }

  private listTestCases(suiteId: string): TestCase[] {
    const rows = this.db.prepare('SELECT * FROM test_cases WHERE suite_id = ? ORDER BY order_index').all(suiteId);
    return rows.map((r: any) => ({
      id: r.id,
      suiteId: r.suite_id,
      description: r.description,
      input: JSON.parse(r.input || '[]'),
      expectedOutput: JSON.parse(r.expected_output || 'null'),
      isBoundary: !!r.is_boundary,
      orderIndex: r.order_index,
    }));
  }

  // Coverage operations
  saveCoverageReport(report: CoverageReport): void {
    const stmt = this.db.prepare(`
      INSERT INTO coverage_reports (id, project_id, run_at, lines_total, lines_covered, branches_total, branches_covered, functions_total, functions_covered, report_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(report.id, report.projectId, report.runAt, report.linesTotal, report.linesCovered, report.branchesTotal, report.branchesCovered, report.functionsTotal, report.functionsCovered, report.reportJson);
  }

  getLatestCoverage(projectId: string): CoverageReport | null {
    const row = this.db.prepare('SELECT * FROM coverage_reports WHERE project_id = ? ORDER BY run_at DESC LIMIT 1').get(projectId);
    if (!row) return null;
    return this.rowToCoverageReport(row);
  }

  // Template operations
  saveTemplate(template: TemplateInfo): void {
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO templates (id, project_id, name, content, is_default)
      VALUES (?, ?, ?, ?, ?)
    `);
    stmt.run(template.id, template.projectId, template.name, template.content, template.isDefault ? 1 : 0);
  }

  listTemplates(projectId?: string): TemplateInfo[] {
    if (projectId) {
      const rows = this.db.prepare('SELECT * FROM templates WHERE project_id = ? OR is_default = 1').all(projectId);
      return rows.map((r: any) => this.rowToTemplate(r));
    }
    const rows = this.db.prepare('SELECT * FROM templates').all();
    return rows.map((r: any) => this.rowToTemplate(r));
  }

  deleteTemplate(id: string): void {
    this.db.prepare('DELETE FROM templates WHERE id = ?').run(id);
  }

  // Row mappers
  private rowToProject(row: any): ProjectInfo {
    return {
      id: row.id,
      name: row.name,
      rootPath: row.root_path,
      framework: row.framework,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private rowToModule(row: any): ModuleInfo {
    return {
      id: row.id,
      projectId: row.project_id,
      filePath: row.file_path,
      fileHash: row.file_hash,
      lastAnalyzedAt: row.last_analyzed_at,
      functions: [],
    };
  }

  private rowToFunction(row: any): FunctionInfo {
    return {
      id: row.id,
      moduleId: row.module_id,
      sourceFilePath: '',
      name: row.name,
      signature: row.signature,
      code: row.code,
      jsdoc: row.jsdoc,
      lineStart: row.line_start,
      lineEnd: row.line_end,
      isExported: !!row.is_exported,
      parameters: [],
      returnType: 'any',
    };
  }

  private rowToTestSuite(row: any): TestSuite {
    return {
      id: row.id,
      functionId: row.function_id,
      filePath: row.file_path,
      generatedAt: row.generated_at,
      lastModifiedAt: row.last_modified_at,
      status: row.status,
      testCases: [],
    };
  }

  private rowToCoverageReport(row: any): CoverageReport {
    return {
      id: row.id,
      projectId: row.project_id,
      runAt: row.run_at,
      linesTotal: row.lines_total,
      linesCovered: row.lines_covered,
      branchesTotal: row.branches_total,
      branchesCovered: row.branches_covered,
      functionsTotal: row.functions_total,
      functionsCovered: row.functions_covered,
      reportJson: row.report_json,
    };
  }

  private rowToTemplate(row: any): TemplateInfo {
    return {
      id: row.id,
      projectId: row.project_id,
      name: row.name,
      content: row.content,
      isDefault: !!row.is_default,
    };
  }

  close(): void {
    this.db.close();
  }
}
