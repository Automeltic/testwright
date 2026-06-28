import { TemplateInfo } from '../types';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

const DEFAULT_JEST_TEMPLATE = `import { {{functionName}} } from '{{importPath}}';

describe('{{functionName}}', () => {
{{#each testCases}}
  it('{{description}}', () => {
    const result = {{../functionName}}({{#each input}}{{#if @index}}, {{/if}}{{formatValue this}}{{/each}});
    expect(result).toEqual({{formatValue expectedOutput}});
  });
{{/each}}
});
`;

const DEFAULT_MOCHA_TEMPLATE = `const { expect } = require('chai');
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

export class TemplateEngine {
  private templates: Map<string, TemplateInfo> = new Map();

  constructor() {
    this.loadDefaults();
  }

  private loadDefaults(): void {
    const now = new Date().toISOString();
    this.templates.set('default-jest', {
      id: crypto.randomUUID(),
      projectId: null,
      name: 'default-jest',
      content: DEFAULT_JEST_TEMPLATE,
      isDefault: true,
    });
    this.templates.set('default-mocha', {
      id: crypto.randomUUID(),
      projectId: null,
      name: 'default-mocha',
      content: DEFAULT_MOCHA_TEMPLATE,
      isDefault: true,
    });
  }

  getTemplate(name: string, framework: 'jest' | 'mocha'): TemplateInfo {
    const key = name === 'default' ? `default-${framework}` : name;
    const template = this.templates.get(key);
    if (template) return template;

    const defaultKey = `default-${framework}`;
    return this.templates.get(defaultKey) || this.templates.get('default-jest')!;
  }

  registerTemplate(name: string, content: string, projectId?: string): TemplateInfo {
    const template: TemplateInfo = {
      id: crypto.randomUUID(),
      projectId: projectId || null,
      name,
      content,
      isDefault: false,
    };
    this.templates.set(name, template);
    return template;
  }

  loadTemplatesFromDir(dirPath: string): void {
    if (!fs.existsSync(dirPath)) return;

    const files = fs.readdirSync(dirPath);
    for (const file of files) {
      if (file.endsWith('.hbs') || file.endsWith('.ejs')) {
        const content = fs.readFileSync(path.join(dirPath, file), 'utf-8');
        const name = path.basename(file, path.extname(file));
        this.registerTemplate(name, content);
      }
    }
  }

  render(template: TemplateInfo, data: any): string {
    const ext = template.name.includes('ejs') ? 'ejs' : 'hbs';

    if (ext === 'ejs') {
      const ejs = require('ejs');
      return ejs.render(template.content, data);
    }

    const Handlebars = require('handlebars');

    Handlebars.registerHelper('formatValue', (val: any) => {
      if (val === null) return 'null';
      if (val === undefined) return 'undefined';
      if (typeof val === 'string') return `'${val.replace(/'/g, "\\'")}'`;
      if (typeof val === 'number') return String(val);
      if (typeof val === 'boolean') return String(val);
      if (Array.isArray(val)) return `[${val.map((v: any) => Handlebars.helpers.formatValue(v)).join(', ')}]`;
      if (typeof val === 'object') return JSON.stringify(val);
      return String(val);
    });

    const compiled = Handlebars.compile(template.content);
    return compiled(data);
  }

  listTemplates(): TemplateInfo[] {
    return Array.from(this.templates.values());
  }
}
