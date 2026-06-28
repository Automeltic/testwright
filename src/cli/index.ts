#!/usr/bin/env node
import { Command } from 'commander';
import { testCommand } from './commands/test';
import { auditCommand } from './commands/audit';
import { initCommand } from './commands/init';
import { serveCommand } from './commands/serve';
import { loadConfig, findConfigFile } from '../config';
import { TestWrightConfig } from '../types';

const program = new Command();

program
  .name('testwright')
  .description('Lightweight CLI that scans JS/TS codebases and auto-generates comprehensive unit tests')
  .version('1.0.0');

program
  .command('test')
  .description('Generate tests for a single file')
  .argument('<file>', 'Path to the source file')
  .option('-o, --output <path>', 'Output directory for test files')
  .option('-f, --framework <framework>', 'Test framework (jest or mocha)')
  .option('-t, --template <template>', 'Template name or path')
  .option('-c, --config <path>', 'Path to config file')
  .option('--no-coverage', 'Skip coverage report')
  .option('--interactive', 'Interactive mode to review test cases')
  .action((file: string, options: any) => {
    const configPath = options.config || findConfigFile();
    const config = loadConfig(configPath);
    if (options.framework) config.framework = options.framework;
    if (options.template) config.template = options.template;
    if (options.output) config.outputDir = options.output;
    if (options.coverage === false) config.coverage = false;
    if (options.interactive) config.interactive = true;
    testCommand(file, config);
  });

program
  .command('audit')
  .description('Scan entire repo and generate tests for all functions')
  .option('-d, --dir <path>', 'Project root directory', process.cwd())
  .option('-f, --framework <framework>', 'Test framework (jest or mocha)')
  .option('-t, --template <template>', 'Template name or path')
  .option('-c, --config <path>', 'Path to config file')
  .option('--no-coverage', 'Skip coverage report')
  .option('--interactive', 'Interactive mode')
  .action((options: any) => {
    const configPath = options.config || findConfigFile(options.dir);
    const config = loadConfig(configPath);
    if (options.framework) config.framework = options.framework;
    if (options.template) config.template = options.template;
    if (options.coverage === false) config.coverage = false;
    if (options.interactive) config.interactive = true;
    auditCommand(options.dir, config);
  });

program
  .command('init')
  .description('Scaffold default config and template files')
  .option('-d, --dir <path>', 'Project root directory', process.cwd())
  .option('-f, --framework <framework>', 'Test framework (jest or mocha)')
  .action((options: any) => {
    initCommand(options.dir, options.framework);
  });

program
  .command('serve')
  .description('Start the web dashboard')
  .option('-p, --port <port>', 'Port to listen on', '3000')
  .option('-d, --dir <path>', 'Project root directory', process.cwd())
  .action((options: any) => {
    serveCommand(parseInt(options.port), options.dir);
  });

program.parse(process.argv);

if (!process.argv.slice(2).length) {
  program.outputHelp();
}
