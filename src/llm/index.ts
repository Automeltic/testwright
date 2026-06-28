import { FunctionInfo, TestCase } from '../types';
import { TestWrightConfig } from '../types';

interface LLMResponse {
  testCases: Array<{
    description: string;
    input: any[];
    expectedOutput: any;
    isBoundary: boolean;
  }>;
}

export class LLMClient {
  private config: TestWrightConfig;

  constructor(config: TestWrightConfig) {
    this.config = config;
  }

  async generateTestCases(func: FunctionInfo): Promise<TestCase[]> {
    if (this.config.llmProvider === 'mock' || !this.hasApiKey()) {
      return this.generateMockTestCases(func);
    }

    try {
      const prompt = this.buildPrompt(func);
      const response = await this.callLLM(prompt);
      return this.parseResponse(response, func.moduleId);
    } catch (err: any) {
      if (this.config.debug) {
        console.error(`LLM call failed: ${err.message}. Falling back to mock.`);
      }
      return this.generateMockTestCases(func);
    }
  }

  private hasApiKey(): boolean {
    return !!(
      process.env.OPENAI_API_KEY ||
      process.env.ANTHROPIC_API_KEY ||
      this.config.localLlmEndpoint
    );
  }

  private buildPrompt(func: FunctionInfo): string {
    return `You are a test generation assistant. Given the following function, generate 3-5 comprehensive test cases including normal cases, edge cases, and boundary conditions.

Function signature: ${func.signature}
Function code:
\`\`\`
${func.code}
\`\`\`
${func.jsdoc ? `JSDoc: ${func.jsdoc}` : ''}

Return a JSON object with a "testCases" array. Each test case has:
- "description": a string describing the test scenario
- "input": an array of arguments to pass to the function
- "expectedOutput": the expected return value
- "isBoundary": boolean indicating if this is a boundary/edge case

Example:
{
  "testCases": [
    {
      "description": "should add two positive numbers",
      "input": [2, 3],
      "expectedOutput": 5,
      "isBoundary": false
    }
  ]
}

Generate realistic inputs and expected outputs based on the function logic. Return ONLY valid JSON.`;
  }

  private async callLLM(prompt: string): Promise<string> {
    const provider = this.config.llmProvider;

    if (provider === 'openai' && process.env.OPENAI_API_KEY) {
      const OpenAI = require('openai');
      const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
      const response = await openai.chat.completions.create({
        model: this.config.llmModel || 'gpt-4-turbo',
        messages: [
          { role: 'system', content: 'You are a test generation assistant. Always respond with valid JSON.' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.3,
        max_tokens: 2000,
      });
      return response.choices[0]?.message?.content || '';
    }

    if (provider === 'anthropic' && process.env.ANTHROPIC_API_KEY) {
      const { Anthropic } = require('@anthropic-ai/sdk');
      const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
      const response = await anthropic.messages.create({
        model: this.config.llmModel || 'claude-3-opus-20240229',
        max_tokens: 2000,
        messages: [{ role: 'user', content: prompt }],
      });
      return response.content[0]?.text || '';
    }

    if (provider === 'local' && this.config.localLlmEndpoint) {
      const response = await fetch(this.config.localLlmEndpoint + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.config.localLlmModel || 'llama3',
          messages: [
            { role: 'system', content: 'Always respond with valid JSON.' },
            { role: 'user', content: prompt },
          ],
          temperature: 0.3,
          max_tokens: 2000,
        }),
      });
      const data: any = await response.json();
      return data.choices?.[0]?.message?.content || '';
    }

    throw new Error('No LLM provider configured');
  }

  private parseResponse(response: string, moduleId: string): TestCase[] {
    try {
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error('No JSON found in response');

      const parsed: LLMResponse = JSON.parse(jsonMatch[0]);
      const { v4: uuidv4 } = require('uuid') || { v4: () => crypto.randomUUID() };
      const crypto = require('crypto');

      return (parsed.testCases || []).map((tc, idx) => ({
        id: crypto.randomUUID(),
        suiteId: '',
        description: tc.description || `test case ${idx + 1}`,
        input: tc.input || [],
        expectedOutput: tc.expectedOutput,
        isBoundary: tc.isBoundary || false,
        orderIndex: idx,
      }));
    } catch (err: any) {
      throw new Error(`Failed to parse LLM response: ${err.message}`);
    }
  }

  generateMockTestCases(func: FunctionInfo): TestCase[] {
    const crypto = require('crypto');
    const testCases: TestCase[] = [];
    const params = func.parameters;

    testCases.push({
      id: crypto.randomUUID(),
      suiteId: '',
      description: `should call ${func.name} with valid arguments`,
      input: params.map((p) => this.getDefaultValue(p.type)),
      expectedOutput: null,
      isBoundary: false,
      orderIndex: 0,
    });

    if (params.length > 0) {
      testCases.push({
        id: crypto.randomUUID(),
        suiteId: '',
        description: `should handle ${params[0].name} being undefined`,
        input: [undefined, ...params.slice(1).map((p) => this.getDefaultValue(p.type))],
        expectedOutput: null,
        isBoundary: true,
        orderIndex: 1,
      });
    }

    if (params.length > 1) {
      testCases.push({
        id: crypto.randomUUID(),
        suiteId: '',
        description: `should handle boundary values for ${params[0].name}`,
        input: [0, ...params.slice(1).map((p) => this.getDefaultValue(p.type))],
        expectedOutput: null,
        isBoundary: true,
        orderIndex: 2,
      });
    }

    testCases.push({
      id: crypto.randomUUID(),
      suiteId: '',
      description: `should handle empty input gracefully`,
      input: params.map(() => null),
      expectedOutput: null,
      isBoundary: true,
      orderIndex: 3,
    });

    return testCases;
  }

  private getDefaultValue(type: string): any {
    switch (type.toLowerCase()) {
      case 'number': return 0;
      case 'string': return '';
      case 'boolean': return false;
      case 'array': return [];
      case 'object': return {};
      default: return null;
    }
  }
}
