import { TestWrightConfig, FunctionInfo, ModuleInfo, ProjectInfo, TestSuite, GenerateResult } from '../../types';
import { StaticAnalyzer } from '../../analyzer';
import { LLMClient } from '../../llm';
import { TestGenerator } from '../../generator';
import { TemplateEngine } from '../../template';
import { DiffPreview } from '../../diff';
import { LocalStorage } from '../../storage';
import { CoverageIntegrator } from '../../coverage';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import chalk from 'chalk';
import ora from 'ora';

export async function testCommand(filePath: string, config: TestWrightConfig): Promise<void> {
  const spinner = ora('Analyzing file...').start();

  try {
    const absolutePath = path.resolve(filePath);
    if (!fs.existsSync(absolutePath)) {
      spinner.fail(`File not found: ${absolutePath}`);
      process.exit(1);
    }

    const analyzer = new StaticAnalyzer();
    const projectRoot = process.cwd();
    const projectId = crypto.randomUUID();

    const project: ProjectInfo = {
      id: projectId,
      name: path.basename(projectRoot),
      rootPath: projectRoot,
      framework: config.framework,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const module = analyzer.analyzeFile(absolutePath, projectId);
    if (!module || module.functions.length === 0) {
      spinner.fail('No functions found in the file');
      process.exit(1);
    }

    spinner.succeed(`Found ${module.functions.length} function(s) in ${path.basename(absolutePath)}`);

    const storage = new LocalStorage();
    const llm = new LLMClient(config);
    const generator = new TestGenerator();
    const templateEngine = new TemplateEngine();
    const diffPreview = new DiffPreview();

    storage.saveProject(project);
    storage.saveModule(module);

    const results: GenerateResult[] = [];

    for (const func of module.functions) {
      spinner.start(`Generating tests for ${chalk.cyan(func.name)}...`);

      storage.saveFunction(func);

      const testCases = await llm.generateTestCases(func);

      const outputDir = path.resolve(config.outputDir);
      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
      }

      const testFileName = `${path.basename(absolutePath, path.extname(absolutePath))}${config.testFileSuffix}.${config.framework === 'jest' ? 'test' : 'spec'}.${absolutePath.endsWith('.ts') || absolutePath.endsWith('.tsx') ? 'ts' : 'js'}`;
      const testFilePath = path.join(outputDir, testFileName);

      const { suite, code } = generator.generateTestSuite(
        func,
        testCases,
        config.framework,
        config.template,
        testFilePath
      );

      let existingCode = '';
      if (fs.existsSync(testFilePath)) {
        existingCode = fs.readFileSync(testFilePath, 'utf-8');
      }

      const diff = diffPreview.generateDiff(existingCode, code);

      if (config.interactive) {
        spinner.stop();
        console.log(chalk.yellow('\n--- Generated Test ---'));
        console.log(code);
        console.log(chalk.yellow('--- End ---\n'));

        const inquirer = require('inquirer');
        const answer = await inquirer.prompt([
          {
            type: 'list',
            name: 'action',
            message: `What do you want to do with the test for ${func.name}?`,
            choices: [
              { name: 'Write test file', value: 'write' },
              { name: 'Skip', value: 'skip' },
              { name: 'View diff', value: 'diff' },
            ],
          },
        ]);

        if (answer.action === 'write') {
          fs.writeFileSync(testFilePath, code, 'utf-8');
          suite.status = 'accepted';
          spinner.succeed(`Test written to ${testFilePath}`);
        } else if (answer.action === 'diff') {
          console.log(diffPreview.generateColorDiff(existingCode, code));
          const confirm = await inquirer.prompt([
            {
              type: 'confirm',
              name: 'write',
              message: 'Write test file?',
              default: true,
            },
          ]);
          if (confirm.write) {
            fs.writeFileSync(testFilePath, code, 'utf-8');
            suite.status = 'accepted';
            spinner.succeed(`Test written to ${testFilePath}`);
          } else {
            suite.status = 'pending';
            spinner.info('Skipped');
          }
        } else {
          suite.status = 'pending';
          spinner.info('Skipped');
        }
      } else {
        fs.writeFileSync(testFilePath, code, 'utf-8');
        suite.status = 'accepted';
        spinner.succeed(`Test written to ${testFilePath}`);
      }

      storage.saveTestSuite(suite);
      results.push({ testSuite: suite, diff, filePath: testFilePath });
    }

    if (config.coverage) {
      spinner.start('Running coverage...');
      const coverage = new CoverageIntegrator();
      const report = await coverage.runCoverage(projectRoot, results.map((r) => r.filePath));
      report.projectId = projectId;
      storage.saveCoverageReport(report);
      spinner.succeed('Coverage report generated');
      console.log(chalk.green('\nCoverage Summary:'));
      console.log(coverage.getCoverageSummary(report));
    }

    console.log(chalk.green(`\n✓ Generated ${results.length} test file(s)`));
    storage.close();
  } catch (err: any) {
    spinner.fail(`Error: ${err.message}`);
    if (config.debug) {
      console.error(err);
    }
    process.exit(1);
  }
}
