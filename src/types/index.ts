export interface TestWrightConfig {
  framework: 'jest' | 'mocha';
  template: string;
  outputDir: string;
  coverage: boolean;
  llmProvider: 'openai' | 'anthropic' | 'local' | 'mock';
  llmModel: string;
  localLlmEndpoint?: string;
  localLlmModel?: string;
  cache: boolean;
  interactive: boolean;
  debug: boolean;
  telemetry: boolean;
  testFileSuffix: string;
  includePatterns: string[];
  excludePatterns: string[];
}

export interface FunctionInfo {
  id: string;
  moduleId: string;
  sourceFilePath: string;
  name: string;
  signature: string;
  code: string;
  jsdoc: string;
  lineStart: number;
  lineEnd: number;
  isExported: boolean;
  parameters: ParameterInfo[];
  returnType: string;
}

export interface ParameterInfo {
  name: string;
  type: string;
  optional: boolean;
  defaultValue?: string;
}

export interface ModuleInfo {
  id: string;
  projectId: string;
  filePath: string;
  fileHash: string;
  lastAnalyzedAt: string;
  functions: FunctionInfo[];
}

export interface TestCase {
  id: string;
  suiteId: string;
  description: string;
  input: any[];
  expectedOutput: any;
  isBoundary: boolean;
  orderIndex: number;
}

export interface TestSuite {
  id: string;
  functionId: string;
  filePath: string;
  generatedAt: string;
  lastModifiedAt: string;
  status: 'pending' | 'accepted' | 'modified';
  testCases: TestCase[];
}

export interface ProjectInfo {
  id: string;
  name: string;
  rootPath: string;
  framework: 'jest' | 'mocha';
  createdAt: string;
  updatedAt: string;
}

export interface CoverageReport {
  id: string;
  projectId: string;
  runAt: string;
  linesTotal: number;
  linesCovered: number;
  branchesTotal: number;
  branchesCovered: number;
  functionsTotal: number;
  functionsCovered: number;
  reportJson: string;
}

export interface TemplateInfo {
  id: string;
  projectId: string | null;
  name: string;
  content: string;
  isDefault: boolean;
}

export interface GenerateResult {
  testSuite: TestSuite;
  diff: string;
  filePath: string;
}

export interface AuditResult {
  projectId: string;
  modulesAnalyzed: number;
  functionsFound: number;
  testsGenerated: number;
  coverageBefore: CoverageReport | null;
  coverageAfter: CoverageReport | null;
  results: GenerateResult[];
}
