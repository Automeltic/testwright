import { TestWrightConfig } from '../types';

const DEFAULT_CONFIG: TestWrightConfig = {
  framework: 'jest',
  template: 'default',
  outputDir: '__tests__',
  coverage: true,
  llmProvider: 'openai',
  llmModel: 'gpt-4-turbo',
  cache: true,
  interactive: false,
  debug: false,
  telemetry: true,
  testFileSuffix: '.test',
  includePatterns: ['src/**/*.{js,ts,jsx,tsx}'],
  excludePatterns: ['node_modules/**', 'dist/**', 'coverage/**', '__tests__/**'],
};

export function getDefaultConfig(): TestWrightConfig {
  return { ...DEFAULT_CONFIG };
}

export function loadConfig(configPath?: string): TestWrightConfig {
  const config = getDefaultConfig();

  if (configPath) {
    try {
      const fs = require('fs');
      const path = require('path');
      const resolvedPath = path.resolve(configPath);
      if (fs.existsSync(resolvedPath)) {
        const content = fs.readFileSync(resolvedPath, 'utf-8');
        const ext = path.extname(resolvedPath);
        let userConfig: Partial<TestWrightConfig>;
        if (ext === '.json') {
          userConfig = JSON.parse(content);
        } else if (ext === '.yaml' || ext === '.yml') {
          const yaml = require('js-yaml');
          userConfig = yaml.load(content) as Partial<TestWrightConfig>;
        } else {
          userConfig = JSON.parse(content);
        }
        Object.assign(config, userConfig);
      }
    } catch {
      // ignore config load errors
    }
  }

  const envOverrides: Record<string, keyof TestWrightConfig> = {
    TW_FRAMEWORK: 'framework',
    TW_TEMPLATE: 'template',
    TW_OUTPUT_DIR: 'outputDir',
    TW_COVERAGE: 'coverage',
    TW_LLM_PROVIDER: 'llmProvider',
    TW_LLM_MODEL: 'llmModel',
    TW_CACHE: 'cache',
    TW_INTERACTIVE: 'interactive',
    TW_DEBUG: 'debug',
    TW_TELEMETRY: 'telemetry',
  };

  for (const [envKey, configKey] of Object.entries(envOverrides)) {
    if (process.env[envKey] !== undefined) {
      const val = process.env[envKey] as string;
      if (val === 'true') (config as any)[configKey] = true;
      else if (val === 'false') (config as any)[configKey] = false;
      else (config as any)[configKey] = val;
    }
  }

  if (process.env.OPENAI_API_KEY) {
    config.llmProvider = 'openai';
  } else if (process.env.ANTHROPIC_API_KEY) {
    config.llmProvider = 'anthropic';
  }

  return config;
}

export function findConfigFile(startDir?: string): string | null {
  const fs = require('fs');
  const path = require('path');
  const dir = startDir || process.cwd();

  const candidates = [
    '.testwrightrc',
    '.testwrightrc.json',
    '.testwrightrc.yaml',
    '.testwrightrc.yml',
    'testwright.config.json',
    'testwright.config.yaml',
    'testwright.config.yml',
  ];

  for (const candidate of candidates) {
    const fullPath = path.join(dir, candidate);
    if (fs.existsSync(fullPath)) {
      return fullPath;
    }
  }

  return null;
}
