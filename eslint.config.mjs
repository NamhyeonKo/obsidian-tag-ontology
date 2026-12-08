import { defineConfig } from 'eslint/config';
import obsidianmd from 'eslint-plugin-obsidianmd';

export default defineConfig([
  { ignores: ['main.js', 'node_modules/', 'validation/', 'examples/', 'scripts/', 'tests/', 'esbuild.config.mjs', 'eslint.config.mjs'] },
  // Obsidian's community scan lints every source file in the repository, so keep only plugin code here.
  { files: ['src/**/*.ts', 'package.json'], extends: obsidianmd.configs.recommended,
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } } },
]);
