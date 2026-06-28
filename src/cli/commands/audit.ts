import { TestWrightConfig, ProjectInfo, ModuleInfo, FunctionInfo, GenerateResult } from '../../types';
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

export async function auditCommand(dir: string, config: TestWrightConfig): Promise<void> {
  const spinner = ora('Scanning repository...').start();

  try {
    const projectRoot = path.resolve(dir);
    if (!fs.existsSync(projectRoot)) {
      spinner.fail(`Directory not found: ${projectRoot}`);
      process.exit(1);
    }

    const analyzer = new StaticAnalyzer();
    const storage = new LocalStorage();
    const llm = new LLMClient(config);
    const generator = new TestGenerator();
    const templateEngine = new TemplateEngine();
    const diffPreview = new DiffPreview();
    const coverage = new CoverageIntegrator();

    const projectId = crypto.randomUUID();
    const project: ProjectInfo = {
      id: projectId,
      name: path.basename(projectRoot),
      rootPath: projectRoot,
      framework: config.framework,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    storage.saveProject(project);

    const files = findSourceFiles(projectRoot, config);
    spinner.succeed(`Found ${files.length} source file(s)`);

    let totalFunctions = 0;
    let totalTestsGenerated = 0;
    const allResults: GenerateResult[] = [];

    for (const file of files) {
      spinner.start(`Analyzing ${path.relative(projectRoot, file)}...`);

      try {
        const module = analyzer.analyzeFile(file, projectId);
        if (!module || module.functions.length === 0) continue;

        storage.saveModule(module);
        totalFunctions += module.functions.length;
        spinner.succeed(`${path.relative(projectRoot, file)}: ${module.functions.length} function(s)`);

        for (const func of module.functions) {
          spinner.start(`Generating tests for ${chalk.cyan(func.name)}...`);

          storage.saveFunction(func);
          const testCases = await llm.generateTestCases(func);

          const outputDir = path.resolve(config.outputDir);
          if (!fs.existsSync(outputDir)) {
            fs.mkdirSync(outputDir, { recursive: true });
          }

          const relPath = path.relative(projectRoot, file);
          const testFileName = `${path.basename(file, path.extname(file))}${config.testFileSuffix}.${config.framework === 'jest' ? 'test' : 'spec'}.${file.endsWith('.ts') || file.endsWith('.tsx') ? 'ts' : 'js'}`;
          const testSubDir = path.dirname(relPath);
          const testDir = path.join(outputDir, testSubDir);
          if (!fs.existsSync(testDir)) {
            fs.mkdirSync(testDir, { recursive: true });
          }
          const testFilePath = path.join(testDir, testFileName);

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
            console.log(chalk.yellow(`\n--- Test for ${func.name} ---`));
            console.log(code);
            console.log(chalk.yellow('--- End ---\n'));

            const inquirer = require('inquirer');
            const answer = await inquirer.prompt([
              {
                type: 'list',
                name: 'action',
                message: `Action for ${func.name}?`,
                choices: [
                  { name: 'Write', value: 'write' },
                  { name: 'Skip', value: 'skip' },
                  { name: 'View diff', value: 'diff' },
                ],
              },
            ]);

            if (answer.action === 'write') {
              fs.writeFileSync(testFilePath, code, 'utf-8');
              suite.status = 'accepted';
              totalTestsGenerated++;
              spinner.succeed(`Written to ${testFilePath}`);
            } else if (answer.action === 'diff') {
              console.log(diffPreview.generateColorDiff(existingCode, code));
              const confirm = await inquirer.prompt([
                { type: 'confirm', name: 'write', message: 'Write?', default: true },
              ]);
              if (confirm.write) {
                fs.writeFileSync(testFilePath, code, 'utf-8');
                suite.status = 'accepted';
                totalTestsGenerated++;
              }
            }
          } else {
            fs.writeFileSync(testFilePath, code, 'utf-8');
            suite.status = 'accepted';
            totalTestsGenerated++;
            spinner.succeed(`Test written for ${func.name}`);
          }

          storage.saveTestSuite(suite);
          allResults.push({ testSuite: suite, diff, filePath: testFilePath });
        }
      } catch (err: any) {
        spinner.fail(`Error analyzing ${file}: ${err.message}`);
      }
    }

    let coverageBefore = null;
    let coverageAfter = null;

    if (config.coverage && allResults.length > 0) {
      spinner.start('Running coverage...');
      coverageAfter = await coverage.runCoverage(projectRoot, allResults.map((r) => r.filePath));
      coverageAfter.projectId = projectId;
      storage.saveCoverageReport(coverageAfter);
      spinner.succeed('Coverage report generated');
    }

    console.log(chalk.green('\n=== Audit Summary ==='));
    console.log(`Files analyzed: ${files.length}`);
    console.log(`Functions found: ${totalFunctions}`);
    console.log(`Tests generated: ${totalTestsGenerated}`);

    if (coverageAfter) {
      console.log(chalk.green('\nCoverage:'));
      console.log(coverage.getCoverageSummary(coverageAfter));
    }

    storage.close();
  } catch (err: any) {
    spinner.fail(`Error: ${err.message}`);
    if (config.debug) {
      console.error(err);
    }
    process.exit(1);
  }
}

function findSourceFiles(dir: string, config: TestWrightConfig): string[] {
  const files: string[] = [];

  function walk(currentDir: string) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);

      const relativePath = path.relative(dir, fullPath);
      const isExcluded = config.excludePatterns.some((pattern) => {
        const patternStr = pattern.replace(/\*\*/g, '.*').replace(/\*/g, '[^/]*');
        return new RegExp(patternStr).test(relativePath);
      });

      if (isExcluded) continue;

      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        const isIncluded = config.includePatterns.some((pattern) => {
          const patternStr = pattern.replace(/\*\*/g, '.*').replace(/\*/g, '[^/]*');
          return new RegExp(patternStr).test(relativePath);
        });
        if (isIncluded) {
          files.push(fullPath);
        }
      }
    }
  }

  walk(dir);
  return files;
}
