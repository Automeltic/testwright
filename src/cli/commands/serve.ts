import express from 'express';
import * as path from 'path';
import * as fs from 'fs';
import chalk from 'chalk';
import { LocalStorage } from '../../storage';
import { StaticAnalyzer } from '../../analyzer';
import { LLMClient } from '../../llm';
import { TestGenerator } from '../../generator';
import { CoverageIntegrator } from '../../coverage';
import { loadConfig, findConfigFile } from '../../config';
import * as crypto from 'crypto';
import { Request, Response } from 'express';

export function serveCommand(port: number, dir: string): void {
  const projectRoot = path.resolve(dir);
  const configPath = findConfigFile(projectRoot);
  const config = loadConfig(configPath || undefined);
  const storage = new LocalStorage();

  const app = express();
  app.use(express.json());

  const router = express.Router();

  function p(params: any, name: string): string {
    const v = params[name];
    return Array.isArray(v) ? v[0] : v;
  }

  router.get('/projects', (_req: Request, res: Response) => {
    res.json(storage.listProjects());
  });

  router.post('/projects', (req: Request, res: Response) => {
    const { name, rootPath, framework } = req.body;
    const project = {
      id: crypto.randomUUID(),
      name: name || path.basename(rootPath || projectRoot),
      rootPath: rootPath || projectRoot,
      framework: framework || 'jest',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    storage.saveProject(project);
    res.json(project);
  });

  router.get('/projects/:id', (req: Request, res: Response) => {
    const id = p(req.params, 'id');
    const project = storage.getProject(id);
    if (!project) { res.status(404).json({ error: 'Project not found' }); return; }
    const modules = storage.listModules(id);
    res.json({ ...project, modules });
  });

  router.delete('/projects/:id', (req: Request, res: Response) => {
    storage.deleteProject(p(req.params, 'id'));
    res.json({ success: true });
  });

  router.get('/projects/:pid/modules', (req: Request, res: Response) => {
    res.json(storage.listModules(p(req.params, 'pid')));
  });

  router.get('/projects/:pid/modules/:mid', (req: Request, res: Response) => {
    const mid = p(req.params, 'mid');
    const mod = storage.getModule(mid);
    if (!mod) { res.status(404).json({ error: 'Module not found' }); return; }
    mod.functions = storage.listFunctions(mid);
    res.json(mod);
  });

  router.get('/projects/:pid/modules/:mid/functions', (req: Request, res: Response) => {
    res.json(storage.listFunctions(p(req.params, 'mid')));
  });

  router.get('/projects/:pid/modules/:mid/functions/:fid', (req: Request, res: Response) => {
    const fid = p(req.params, 'fid');
    const func = storage.getFunction(fid);
    if (!func) { res.status(404).json({ error: 'Function not found' }); return; }
    const suite = storage.getTestSuite(fid);
    res.json({ ...func, testSuite: suite });
  });

  router.post('/projects/:pid/modules/:mid/functions/:fid/generate', async (req: Request, res: Response) => {
    try {
      const fid = p(req.params, 'fid');
      const func = storage.getFunction(fid);
      if (!func) { res.status(404).json({ error: 'Function not found' }); return; }

      const llm = new LLMClient(config);
      const generator = new TestGenerator();
      const testCases = await llm.generateTestCases(func);
      const testFilePath = path.join(projectRoot, config.outputDir, `${func.name}.test.ts`);

      const { suite, code } = generator.generateTestSuite(func, testCases, config.framework, config.template, testFilePath);

      const testDir = path.dirname(testFilePath);
      if (!fs.existsSync(testDir)) fs.mkdirSync(testDir, { recursive: true });
      fs.writeFileSync(testFilePath, code, 'utf-8');
      storage.saveTestSuite(suite);

      res.json({ testSuite: suite, code, filePath: testFilePath });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/projects/:pid/modules/:mid/generate', async (req: Request, res: Response) => {
    try {
      const functions = storage.listFunctions(p(req.params, 'mid'));
      const results: Array<{ function: string; filePath: string }> = [];
      const llm = new LLMClient(config);
      const generator = new TestGenerator();

      for (const func of functions) {
        const testCases = await llm.generateTestCases(func);
        const testFilePath = path.join(projectRoot, config.outputDir, `${func.name}.test.ts`);
        const { suite, code } = generator.generateTestSuite(func, testCases, config.framework, config.template, testFilePath);
        const testDir = path.dirname(testFilePath);
        if (!fs.existsSync(testDir)) fs.mkdirSync(testDir, { recursive: true });
        fs.writeFileSync(testFilePath, code, 'utf-8');
        storage.saveTestSuite(suite);
        results.push({ function: func.name, filePath: testFilePath });
      }

      res.json({ generated: results.length, results });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/projects/:pid/audit', async (req: Request, res: Response) => {
    try {
      const pid = p(req.params, 'pid');
      const project = storage.getProject(pid);
      if (!project) { res.status(404).json({ error: 'Project not found' }); return; }

      const analyzer = new StaticAnalyzer();
      const llm = new LLMClient(config);
      const generator = new TestGenerator();
      const files = findSourceFiles(project.rootPath, config);
      let totalFunctions = 0;
      let totalGenerated = 0;

      for (const file of files) {
        const module = analyzer.analyzeFile(file, project.id);
        if (!module) continue;
        storage.saveModule(module);
        for (const func of module.functions) {
          storage.saveFunction(func);
          const testCases = await llm.generateTestCases(func);
          const testFilePath = path.join(projectRoot, config.outputDir, `${func.name}.test.ts`);
          const { suite, code } = generator.generateTestSuite(func, testCases, config.framework, config.template, testFilePath);
          const testDir = path.dirname(testFilePath);
          if (!fs.existsSync(testDir)) fs.mkdirSync(testDir, { recursive: true });
          fs.writeFileSync(testFilePath, code, 'utf-8');
          storage.saveTestSuite(suite);
          totalGenerated++;
          totalFunctions++;
        }
      }

      res.json({ filesAnalyzed: files.length, functionsFound: totalFunctions, testsGenerated: totalGenerated });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get('/projects/:pid/templates', (req: Request, res: Response) => {
    res.json(storage.listTemplates(p(req.params, 'pid')));
  });

  router.post('/projects/:pid/templates', (req: Request, res: Response) => {
    const { name, content } = req.body;
    const template = {
      id: crypto.randomUUID(),
      projectId: p(req.params, 'pid'),
      name,
      content,
      isDefault: false,
    };
    storage.saveTemplate(template);
    res.json(template);
  });

  router.delete('/projects/:pid/templates/:tid', (req: Request, res: Response) => {
    storage.deleteTemplate(p(req.params, 'tid'));
    res.json({ success: true });
  });

  router.get('/projects/:pid/coverage', (req: Request, res: Response) => {
    const report = storage.getLatestCoverage(p(req.params, 'pid'));
    if (!report) { res.json(null); return; }
    res.json(report);
  });

  router.post('/projects/:pid/coverage', async (req: Request, res: Response) => {
    try {
      const coverage = new CoverageIntegrator();
      const report = await coverage.runCoverage(projectRoot, []);
      report.projectId = p(req.params, 'pid');
      storage.saveCoverageReport(report);
      res.json(report);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.use('/api/v1', router);

  const webDistPath = path.join(__dirname, '..', '..', '..', 'web', 'dist');
  if (fs.existsSync(webDistPath)) {
    app.use(express.static(webDistPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(webDistPath, 'index.html'));
    });
  }

  app.listen(port, () => {
    console.log(chalk.green(`\n  TestWright Dashboard running at http://localhost:${port}`));
    console.log(chalk.cyan(`  API: http://localhost:${port}/api/v1`));
    console.log(chalk.yellow('\n  Press Ctrl+C to stop\n'));
  });
}

function findSourceFiles(dir: string, config: any): string[] {
  const files: string[] = [];
  function walk(currentDir: string) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      const relativePath = path.relative(dir, fullPath);
      const isExcluded = (config.excludePatterns || []).some((pattern: string) => {
        const p = pattern.replace(/\*\*/g, '.*').replace(/\*/g, '[^/]*');
        return new RegExp(p).test(relativePath);
      });
      if (isExcluded) continue;
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        const isIncluded = (config.includePatterns || ['src/**/*.{js,ts,jsx,tsx}']).some((pattern: string) => {
          const p = pattern.replace(/\*\*/g, '.*').replace(/\*/g, '[^/]*');
          return new RegExp(p).test(relativePath);
        });
        if (isIncluded) files.push(fullPath);
      }
    }
  }
  walk(dir);
  return files;
}
