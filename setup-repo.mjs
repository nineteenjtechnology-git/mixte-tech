// Run once from the repository root: node setup-repo.mjs <leadUser> <backendUser>
// Creates only missing files; existing files are never overwritten.
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { dirname } from 'node:path';

const [lead, backend] = process.argv.slice(2).map((u) => u.replace(/^@/, ''));
const validUser = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
if (![lead, backend].every((u) => u && validUser.test(u))) {
  console.error('Usage: node setup-repo.mjs <leadUser> <backendUser>');
  process.exit(1);
}
if (!existsSync('.git')) {
  console.error('Run this script at the root of the cloned repository.');
  process.exit(1);
}

const lines = (...l) => l.join('\n') + '\n';

const files = {
  '.editorconfig': lines(
    'root = true', '', '[*]', 'charset = utf-8', 'end_of_line = lf',
    'indent_style = space', 'indent_size = 2', 'insert_final_newline = true',
  ),
  '.gitattributes': lines('* text=auto eol=lf'),
  '.prettierrc': lines('{ "singleQuote": true, "printWidth": 100 }'),
  '.env.example': lines(
    '# Public values only. Never put the service role key here.',
    'SUPABASE_URL=', 'SUPABASE_ANON_KEY=',
  ),
  'eslint.config.js': lines(
    "import js from '@eslint/js';",
    "import globals from 'globals';",
    '',
    'export default [',
    '  js.configs.recommended,',
    "  { languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: globals.browser } },",
    '];',
  ),
  'package.json': JSON.stringify({
    name: 'mixte-tech', private: true, type: 'module',
    scripts: {
      lint: 'eslint web --no-error-on-unmatched-pattern',
      'format:check': 'prettier --check "web/**/*.{js,css,html}" --no-error-on-unmatched-pattern',
      format: 'prettier --write "web/**/*.{js,css,html}" --no-error-on-unmatched-pattern',
    },
    devDependencies: {
      '@eslint/js': '^9.0.0', eslint: '^9.0.0', globals: '^15.0.0', prettier: '^3.0.0',
    },
  }, null, 2) + '\n',
  '.github/CODEOWNERS': lines(
    '# Every pull request needs one approval from the lead or the backend owner.',
    `* @${lead} @${backend}`,
  ),
  '.github/pull_request_template.md': lines(
    '## Séance', '', 'Exemple : B4', '', '## Changements', '', '## Tests réalisés', '',
    '## Vérifications', '',
    '- [ ] Aucun secret ni donnée réelle',
    '- [ ] Vérifié sur mobile (360 px)',
    '- [ ] Droits d’accès testés si la base est touchée',
  ),
  '.github/workflows/ci.yml': lines(
    'name: CI',
    'on:',
    '  pull_request:',
    '  push:',
    '    branches: [main]',
    'permissions:',
    '  contents: read',
    'jobs:',
    '  checks:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - uses: actions/checkout@v5',
    '      - uses: actions/setup-node@v5',
    '        with:',
    '          node-version: 22',
    '      - run: npm ci',
    '      - run: npm run lint',
    '      - run: npm run format:check',
    '  secrets:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - uses: actions/checkout@v5',
    '        with:',
    '          fetch-depth: 0',
    '      - run: docker run --rm -v "$GITHUB_WORKSPACE:/repo" ghcr.io/gitleaks/gitleaks:v8.24.0 git /repo --redact',
  ),
};

const keep = [
  'web/public', 'web/participant', 'web/admin', 'web/delegate', 'web/shared/styles',
  'supabase/migrations', 'supabase/functions', 'supabase/tests', 'tests', 'docs',
];
for (const dir of keep) files[`${dir}/.gitkeep`] = '';

for (const [path, content] of Object.entries(files)) {
  if (existsSync(path)) {
    console.log(`kept     ${path}`);
    continue;
  }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
  console.log(`created  ${path}`);
}

// .gitignore is merged: only missing entries are appended.
const ignore = ['node_modules/', '.env', '.env.*', '!.env.example', 'supabase/.temp/', 'dist/', '*.log'];
const current = existsSync('.gitignore') ? readFileSync('.gitignore', 'utf8') : '';
const missing = ignore.filter((e) => !current.split(/\r?\n/).includes(e));
if (missing.length) {
  appendFileSync('.gitignore', `${current && !current.endsWith('\n') ? '\n' : ''}${missing.join('\n')}\n`);
  console.log(`updated  .gitignore (+${missing.length})`);
}
