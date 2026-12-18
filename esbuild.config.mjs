import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { licenseNotice } from './scripts/notices.mjs';

const stripForceGraphStyleInject = {
  name: 'strip-force-graph-style-inject',
  setup(pluginBuild) {
    pluginBuild.onLoad({ filter: /force-graph[\\/]dist[\\/]force-graph\.mjs$/ }, async args => {
      const src = await readFile(args.path, 'utf8');
      return { contents: src.replace('styleInject(css_248z);', ''), loader: 'js' };
    });
  },
};

const result = await build({
  entryPoints: ['src/main.ts'],
  bundle: true,
  external: ['obsidian'],
  // three-render-objects imports the WebGPU renderer, three-forcegraph the ngraph engine, and force-graph float-tooltip,
  // none of which are used at runtime (see the stubs).
  alias: {
    'three/webgpu': './src/webgpu-stub.ts',
    'ngraph.forcelayout': './src/ngraph-stub.ts',
    'float-tooltip': './src/noop-tooltip.ts',
  },
  plugins: [stripForceGraphStyleInject],
  format: 'cjs',
  target: 'es2021',
  charset: 'utf8',
  outfile: 'main.js',
  sourcemap: false,
  minify: true,
  metafile: true,
  // The bundled packages' licence notices, which minifying would otherwise drop.
  banner: { js: licenseNotice(fileURLToPath(new URL('.', import.meta.url))) },
});
const external = Object.values(result.metafile.outputs).flatMap(output => output.imports.filter(item => item.external).map(item => item.path));
assert.deepEqual([...new Set(external)].sort(), ['obsidian'], 'The plugin must require only obsidian at runtime.');
