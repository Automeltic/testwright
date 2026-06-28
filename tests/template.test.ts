import { TemplateEngine } from '../src/template';

describe('TemplateEngine', () => {
  const engine = new TemplateEngine();

  test('getTemplate returns default jest template', () => {
    const template = engine.getTemplate('default', 'jest');
    expect(template).toBeDefined();
    expect(template.name).toBe('default-jest');
    expect(template.isDefault).toBe(true);
    expect(template.content).toContain('describe');
    expect(template.content).toContain('expect');
  });

  test('getTemplate returns default mocha template', () => {
    const template = engine.getTemplate('default', 'mocha');
    expect(template).toBeDefined();
    expect(template.name).toBe('default-mocha');
    expect(template.content).toContain('chai');
  });

  test('registerTemplate adds a custom template', () => {
    const custom = engine.registerTemplate('custom', 'Custom: {{functionName}}');
    expect(custom.name).toBe('custom');
    expect(custom.isDefault).toBe(false);
  });

  test('render compiles handlebars template', () => {
    const template = engine.getTemplate('default', 'jest');
    const data = {
      functionName: 'add',
      importPath: './math',
      testCases: [
        { description: 'test 1', input: [1, 2], expectedOutput: 3 },
      ],
    };
    const result = engine.render(template, data);
    expect(result).toContain("import { add } from './math'");
    expect(result).toContain("describe('add'");
    expect(result).toContain("it('test 1'");
  });

  test('listTemplates returns all templates', () => {
    const templates = engine.listTemplates();
    expect(templates.length).toBeGreaterThanOrEqual(2);
  });
});
