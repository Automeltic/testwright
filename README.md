# TestWright

> Lightweight Node.js CLI that scans JavaScript/TypeScript codebases, infers function behavior, and automatically scaffolds comprehensive unit tests.

[![npm version](https://img.shields.io/npm/v/testwright.svg)](https://www.npmjs.com/package/testwright)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## Features

- **Zero-configuration** - Works out of the box with any Node.js project
- **Static analysis** - Parses JS/TS files to extract function signatures, types, and JSDoc
- **LLM-powered test generation** - Uses OpenAI, Anthropic, or local models to suggest realistic test cases
- **Mock fallback** - Generates sensible test cases even without an API key
- **Jest & Mocha support** - Generate tests for your preferred framework
- **Full-repo audit** - Scan entire codebase and generate tests for all functions
- **Diff preview** - See what changed before writing test files
- **Coverage integration** - Run nyc after generation and report coverage delta
- **Custom templates** - Use Handlebars or EJS templates for test output
- **SQLite caching** - Cache analysis results to avoid re-parsing unchanged files
- **Interactive mode** - Review, accept, reject, or modify generated tests
- **Web dashboard** - Local UI for visualizing audit results, diffs, and coverage
- **CI/CD ready** - Can be integrated into GitHub Actions and other pipelines

## Installation

```bash
npm install -g testwright
```

Or use directly with npx:

```bash
npx testwright --help
```

## Quick Start

### 1. Initialize configuration

```bash
tw init
```

This creates `.testwrightrc.json` and template files in your project.

### 2. Set your LLM API key

```bash
cp .env.example .env
# Edit .env and add your OPENAI_API_KEY
```

Without an API key, TestWright uses mock test generation (still useful for basic scaffolding).

### 3. Generate tests for a single file

```bash
tw test src/math.js
```

### 4. Scan the entire repo

```bash
tw audit
```

### 5. Start the web dashboard

```bash
tw serve
```

## CLI Commands

### `tw test <file>`

Generate tests for a single file.

| Option | Description |
|--------|-------------|
| `-o, --output <path>` | Output directory for test files (default: `__tests__`) |
| `-f, --framework <framework>` | Test framework: `jest` or `mocha` (default: `jest`) |
| `-t, --template <template>` | Template name or path |
| `-c, --config <path>` | Path to config file |
| `--no-coverage` | Skip coverage report |
| `--interactive` | Interactive mode to review test cases |

### `tw audit`

Scan the entire repository and generate tests for all functions.

| Option | Description |
|--------|-------------|
| `-d, --dir <path>` | Project root directory (default: current directory) |
| `-f, --framework <framework>` | Test framework |
| `-t, --template <template>` | Template name or path |
| `-c, --config <path>` | Path to config file |
| `--no-coverage` | Skip coverage report |
| `--interactive` | Interactive mode |

### `tw init`

Scaffold default configuration and template files.

| Option | Description |
|--------|-------------|
| `-d, --dir <path>` | Project root directory |
| `-f, --framework <framework>` | Test framework |

### `tw serve`

Start the web dashboard for visual diff preview and coverage charts.

| Option | Description |
|--------|-------------|
| `-p, --port <port>` | Port to listen on (default: `3000`) |
| `-d, --dir <path>` | Project root directory |

## Configuration

TestWright looks for configuration in `.testwrightrc`, `.testwrightrc.json`, `.testwrightrc.yaml`, or `testwright.config.json`.

Example `.testwrightrc.json`:

```json
{
  "framework": "jest",
  "template": "default",
  "outputDir": "__tests__",
  "coverage": true,
  "llmProvider": "openai",
  "llmModel": "gpt-4-turbo",
  "cache": true,
  "interactive": false,
  "debug": false,
  "telemetry": true,
  "testFileSuffix": ".test",
  "includePatterns": ["src/**/*.{js,ts,jsx,tsx}"],
  "excludePatterns": ["node_modules/**", "dist/**", "coverage/**", "__tests__/**"]
}
```

Environment variables override config file values:

| Variable | Description |
|----------|-------------|
| `OPENAI_API_KEY` | OpenAI API key |
| `ANTHROPIC_API_KEY` | Anthropic API key |
| `TW_FRAMEWORK` | Test framework (`jest` or `mocha`) |
| `TW_DEBUG` | Enable debug logging |
| `TW_COVERAGE` | Enable/disable coverage |
| `TW_LLM_PROVIDER` | LLM provider (`openai`, `anthropic`, `local`) |
| `TW_LLM_MODEL` | LLM model name |

## Custom Templates

TestWright uses Handlebars templates. Create `.hbs` files in `.testwright/templates/`:

```handlebars
import { {{functionName}} } from '{{importPath}}';

describe('{{functionName}}', () => {
{{#each testCases}}
  it('{{description}}', () => {
    const result = {{../functionName}}({{#each input}}{{#if @index}}, {{/if}}{{formatValue this}}{{/each}});
    expect(result).toEqual({{formatValue expectedOutput}});
  });
{{/each}}
});
```

Available template variables:
- `functionName` - Name of the function
- `signature` - Function signature
- `jsdoc` - JSDoc comment
- `code` - Function body
- `isExported` - Whether the function is exported
- `framework` - Test framework
- `importPath` - Relative import path
- `testCases` - Array of test cases with `description`, `input`, `expectedOutput`, `isBoundary`

## API (Web Dashboard)

When running `tw serve`, the following REST API is available at `http://localhost:3000/api/v1`:

| Method | Path | Description |
|--------|------|-------------|
| GET | `/projects` | List all projects |
| POST | `/projects` | Create a new project |
| GET | `/projects/:id` | Get project details |
| DELETE | `/projects/:id` | Delete a project |
| GET | `/projects/:pid/modules` | List modules in project |
| GET | `/projects/:pid/modules/:mid` | Get module details |
| GET | `/projects/:pid/modules/:mid/functions` | List functions in module |
| GET | `/projects/:pid/modules/:mid/functions/:fid` | Get function details with test suite |
| POST | `/projects/:pid/modules/:mid/functions/:fid/generate` | Generate tests for a function |
| POST | `/projects/:pid/modules/:mid/generate` | Generate tests for all functions in module |
| POST | `/projects/:pid/audit` | Run full audit on project |
| GET | `/projects/:pid/templates` | List templates |
| POST | `/projects/:pid/templates` | Create/update a template |
| DELETE | `/projects/:pid/templates/:tid` | Delete a template |
| GET | `/projects/:pid/coverage` | Get latest coverage report |
| POST | `/projects/:pid/coverage` | Run coverage |

## Architecture

```
User Terminal
     │
     ▼
  ┌─────────────┐
  │  CLI Router  │  (Commander.js)
  └──────┬──────┘
         │
  ┌──────▼──────┐
  │  Core Engine │
  └──────┬──────┘
         │
  ┌──────▼──────┐  ┌──────────────┐  ┌──────────────┐
  │   Static    │  │  LLM Client  │  │    Test      │
  │  Analyzer   │──│  (LangChain) │──│  Generator   │
  │ (Babel AST) │  │              │  │              │
  └─────────────┘  └──────────────┘  └──────┬───────┘
                                            │
  ┌─────────────┐  ┌──────────────┐  ┌──────▼───────┐
  │   Coverage  │  │   Template   │  │    Diff      │
  │ Integrator  │  │   Engine     │  │   Preview    │
  │   (nyc)     │  │ (Handlebars) │  │              │
  └─────────────┘  └──────────────┘  └──────────────┘
                                            │
  ┌─────────────┐  ┌──────────────┐        │
  │   Local     │  │     Web      │◄───────┘
  │   Storage   │  │  Dashboard   │
  │  (SQLite)   │  │ (Express+UI) │
  └─────────────┘  └──────────────┘
```

## Development

```bash
# Clone the repository
git clone https://github.com/yourusername/testwright.git
cd testwright

# Install dependencies
npm install

# Build
npm run build

# Run tests
npm test

# Run tests with coverage
npm run test:coverage

# Run the CLI in development mode
npm run dev -- test src/example.js
```

## License

MIT
