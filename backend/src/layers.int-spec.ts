import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const REPOSITORY_ROOT = path.resolve(__dirname, '..', '..');
const ESLINT = path.join(REPOSITORY_ROOT, 'node_modules', '.bin', 'eslint');
const LAYER_RULE = 'no-restricted-imports';

interface LintMessage {
  ruleId: string | null;
  message: string;
}

function isLintMessage(value: unknown): value is LintMessage {
  return typeof value === 'object' && value !== null && 'ruleId' in value && 'message' in value;
}

/** Reads the messages from the JSON report of ESLint for one file. */
function messagesOf(report: string): LintMessage[] {
  const parsed: unknown = JSON.parse(report);
  if (!Array.isArray(parsed)) {
    throw new Error(`Not an ESLint report: ${report}`);
  }
  const reports: unknown[] = parsed;
  const file = reports[0];
  if (typeof file !== 'object' || file === null || !('messages' in file)) {
    throw new Error(`Not an ESLint report: ${report}`);
  }
  const { messages } = file;
  if (!Array.isArray(messages)) {
    throw new Error(`Not an ESLint report: ${report}`);
  }
  return messages.filter(isLintMessage);
}

function runEslint(file: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      ESLINT,
      ['--format', 'json', file],
      { cwd: REPOSITORY_ROOT },
      (error, stdout, stderr) => {
        // ESLint exits with 1 when it finds a problem. The report is then in stdout.
        if (stdout.trim().startsWith('[')) {
          resolve(stdout);
        } else {
          reject(error ?? new Error(stderr));
        }
      },
    );
  });
}

/**
 * Writes a temporary file with `code` into a layer folder, runs the linter of the repository
 * on it, and gives the messages of the layer rule.
 */
async function layerMessages(layer: string, code: string): Promise<string[]> {
  const file = path.join(__dirname, layer, `layer-check-${randomUUID()}.ts`);
  await writeFile(file, code);
  try {
    const messages = messagesOf(await runEslint(file));
    return messages.filter((m) => m.ruleId === LAYER_RULE).map((m) => m.message);
  } finally {
    await rm(file, { force: true });
  }
}

const importOf = (specifier: string): string => `import '${specifier}';\n`;

describe('layer rule of the linter (plan section 2.2)', () => {
  it.each([
    ['domain', './../infra/config/config', 'infra'],
    ['domain', '../api/health.controller', 'api'],
    ['infra', '../api/health.controller', 'api'],
    ['app', '../api/health.controller', 'api'],
    ['api', '../infra/config/config', 'infra'],
  ])('a file in %s that imports %s fails', async (layer, specifier, forbidden) => {
    const messages = await layerMessages(layer, importOf(specifier));

    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain(`cannot import from the ${forbidden} layer`);
  });

  it.each(['@nestjs/common', 'knex', 'zod'])(
    'a file in domain that imports the package %s fails',
    async (specifier) => {
      const messages = await layerMessages('domain', importOf(specifier));

      expect(messages).toHaveLength(1);
    },
  );

  it.each([
    ['infra', '../domain/interfaces/clock.interface'],
    ['infra', './clock/system-clock'],
    ['api', '../domain/enums'],
    ['api', '../app/competitor/competitor.service'],
    ['app', '../infra/data/knex/dal/competitor/add-competitor'],
    ['app', '../domain/enums'],
    ['domain', './enums'],
  ])('a file in %s that imports %s passes', async (layer, specifier) => {
    expect(await layerMessages(layer, importOf(specifier))).toEqual([]);
  });
});
