import * as fs from 'fs';
import * as path from 'path';
import chalk from 'chalk';

export function initCommand(dir: string, framework?: string): void {
  const projectRoot = path.resolve(dir);
  const testwrightDir = path.join(projectRoot, '.testwright');
  const templatesDir = path.join(testwrightDir, 'templates');

  console.log(chalk.cyan('Initializing TestWright...'));

  if (!fs.existsSync(testwrightDir)) {
    fs.mkdirSync(testwrightDir, { recursive: true });
  }

  if (!fs.existsSync(templatesDir)) {
    fs.mkdirSync(templatesDir, { recursive: true });
  }

  const configPath = path.join(projectRoot, '.testwrightrc.json');
  if (!fs.existsSync(configPath)) {
    const defaultConfig = {
      framework: framework || 'jest',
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
    fs.writeFileSync(configPath, JSON.stringify(defaultConfig, null, 2), 'utf-8');
    console.log(chalk.green(`  ✓ Created ${path.relative(projectRoot, configPath)}`));
  } else {
    console.log(chalk.yellow(`  - ${path.relative(projectRoot, configPath)} already exists`));
  }

  const jestTemplate = `import { {{functionName}} } from '{{importPath}}';

describe('{{functionName}}', () => {
{{#each testCases}}
  it('{{description}}', () => {
    const result = {{../functionName}}({{#each input}}{{#if @index}}, {{/if}}{{formatValue this}}{{/each}});
    expect(result).toEqual({{formatValue expectedOutput}});
  });
{{/each}}
});
`;

  const mochaTemplate = `const { expect } = require('chai');
const { {{functionName}} } = require('{{importPath}}');

describe('{{functionName}}', () => {
{{#each testCases}}
  it('{{description}}', () => {
    const result = {{../functionName}}({{#each input}}{{#if @index}}, {{/if}}{{formatValue this}}{{/each}});
    expect(result).to.deep.equal({{formatValue expectedOutput}});
  });
{{/each}}
});
`;

  const jestTemplatePath = path.join(templatesDir, 'jest.hbs');
  if (!fs.existsSync(jestTemplatePath)) {
    fs.writeFileSync(jestTemplatePath, jestTemplate, 'utf-8');
    console.log(chalk.green(`  ✓ Created ${path.relative(projectRoot, jestTemplatePath)}`));
  }

  const mochaTemplatePath = path.join(templatesDir, 'mocha.hbs');
  if (!fs.existsSync(mochaTemplatePath)) {
    fs.writeFileSync(mochaTemplatePath, mochaTemplate, 'utf-8');
    console.log(chalk.green(`  ✓ Created ${path.relative(projectRoot, mochaTemplatePath)}`));
  }

  const gitignorePath = path.join(projectRoot, '.gitignore');
  const testwrightGitignore = '\n# TestWright\n.testwright/cache.db\n';
  if (fs.existsSync(gitignorePath)) {
    const content = fs.readFileSync(gitignorePath, 'utf-8');
    if (!content.includes('.testwright/cache.db')) {
      fs.appendFileSync(gitignorePath, testwrightGitignore);
      console.log(chalk.green(`  ✓ Updated ${path.relative(projectRoot, gitignorePath)}`));
    }
  }

  console.log(chalk.green('\n✓ TestWright initialized successfully!'));
  console.log(chalk.cyan('\nNext steps:'));
  console.log('  1. Set your LLM API key in .env (see .env.example)');
  console.log('  2. Run `tw test src/your-file.ts` to generate tests for a file');
  console.log('  3. Run `tw audit` to scan the entire repo');
  console.log('  4. Run `tw serve` to start the web dashboard');
}
