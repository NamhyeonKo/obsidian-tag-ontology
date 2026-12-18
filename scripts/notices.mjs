import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';

const read = (dir) => JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));

function resolvePackage(name, from, root) {
  const candidates = [];
  for (const start of [from, realpathSync(from), root]) {
    let cur = start;
    while (true) {
      candidates.push(join(cur, 'node_modules', name));
      const parent = dirname(cur);
      if (parent === cur) break;
      cur = parent;
    }
  }
  return candidates.find(each => existsSync(join(each, 'package.json')));
}

// The licence of every package the bundle takes code from (the runtime dependencies and theirs), as one comment for the top of
// main.js. MIT, ISC and BSD ask that their notice goes with every copy, and minifying drops the ones inside the code.
// Packages that ship the same text share one copy of it.
export function licenseNotice(root) {
  const found = new Map();
  const visit = (name, from) => {
    if (found.has(name)) return;
    const dir = resolvePackage(name, from, root);
    if (!dir) throw new Error(`Dependency not installed: ${name}`);
    found.set(name, dir);
    for (const dependency of Object.keys(read(dir).dependencies ?? {})) visit(dependency, dir);
  };
  for (const name of Object.keys(read(root).dependencies ?? {})) visit(name, root);
  const byText = new Map();
  for (const [name, dir] of [...found].sort(([a], [b]) => a.localeCompare(b))) {
    const pkg = read(dir), file = readdirSync(dir).find(each => /^licen[cs]e(\.(md|txt))?$/i.test(each));
    const text = file ? readFileSync(join(dir, file), 'utf8').trim() : String(pkg.license);
    byText.set(text, [...byText.get(text) ?? [], `${name}@${pkg.version}`]);
  }
  const body = [...byText].map(([text, names]) => `${names.join(', ')}\n\n${text}`).join('\n\n---\n\n');
  // A licence text must not end the comment early.
  return `/*!\nTag Ontology bundles the packages below. Their licences follow.\n\n${body.replaceAll('*/', '* /')}\n*/`;
}
