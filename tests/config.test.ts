import { loadConfig, getDefaultConfig, findConfigFile } from '../src/config';
import * as fs from 'fs';
import * as path from 'fs';

describe('Config', () => {
  beforeEach(() => {
    delete process.env.TW_FRAMEWORK;
    delete process.env.TW_DEBUG;
    delete process.env.OPENAI_API_KEY;
  });

  test('getDefaultConfig returns sensible defaults', () => {
    const config = getDefaultConfig();
    expect(config.framework).toBe('jest');
    expect(config.outputDir).toBe('__tests__');
    expect(config.coverage).toBe(true);
    expect(config.llmProvider).toBe('openai');
    expect(config.llmModel).toBe('gpt-4-turbo');
    expect(config.cache).toBe(true);
    expect(config.includePatterns).toContain('src/**/*.{js,ts,jsx,tsx}');
  });

  test('loadConfig returns defaults when no config path given', () => {
    const config = loadConfig();
    expect(config.framework).toBe('jest');
  });

  test('loadConfig reads env overrides', () => {
    process.env.TW_FRAMEWORK = 'mocha';
    process.env.TW_DEBUG = 'true';
    const config = loadConfig();
    expect(config.framework).toBe('mocha');
    expect(config.debug).toBe(true);
  });

  test('loadConfig detects OPENAI_API_KEY', () => {
    process.env.OPENAI_API_KEY = 'sk-test';
    const config = loadConfig();
    expect(config.llmProvider).toBe('openai');
  });

  test('findConfigFile returns null when no config exists', () => {
    const result = findConfigFile('/tmp');
    expect(result).toBeNull();
  });
});
