import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const docsRoot = 'docs';
const skillRoot = `${docsRoot}/.agents/skills`;
const instructionsFile = `${docsRoot}/AGENTS.md`;
const pending = new Set(['README.md']);
const errors = [];

function readOptionalDirectory(directory) {
  return readdir(path.join(root, directory), { withFileTypes: true }).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
}

async function checkSetup() {
  const docs = await readOptionalDirectory(docsRoot);
  for (const entry of docs) {
    if (entry.isFile() && entry.name.endsWith('.md')) pending.add(`${docsRoot}/${entry.name}`);
  }
  const instructions = pending.has(instructionsFile)
    ? await readFile(path.join(root, instructionsFile), 'utf8')
    : null;
  const skills = (await readOptionalDirectory(skillRoot))
    .filter(entry => entry.isDirectory());
  if (instructions !== null && skills.length === 0) errors.push('No project skills found.');

  for (const { name } of skills) {
    const file = `${skillRoot}/${name}/SKILL.md`;
    const body = await readFile(path.join(root, file), 'utf8');
    const header = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(body)?.[1] ?? '';
    const declaredName = /^name:[ \t]*(.+)$/m.exec(header)?.[1].trim();
    if (declaredName !== name || !/^description:[ \t]+\S/m.test(header)) {
      errors.push(`${file}: Check the skill name and description.`);
    }
    const linkTarget = path.posix.relative(docsRoot, file);
    if (instructions !== null && !instructions.includes(`](${linkTarget})`)) {
      errors.push(`${instructionsFile}: Missing link to ${file}.`);
    }
    pending.add(file);
  }

  for (const file of pending) {
    const body = await readFile(path.join(root, file), 'utf8');
    const prose = body.replace(/^```[^\n]*\n[\s\S]*?^```/gm, '');
    for (const [, target] of prose.matchAll(/\[[^\]\n]*\]\(([^)\s]+)\)/g)) {
      if (/^(?:[a-z][a-z\d+.-]*:|#)/i.test(target)) continue;
      const relative = path.posix.normalize(path.posix.join(path.posix.dirname(file), target.split('#')[0]));
      if (!(await stat(path.join(root, relative)).catch(() => null))?.isFile()) {
        errors.push(`${file}: Missing file ${relative}.`);
      } else if (relative.endsWith('.md')) {
        pending.add(relative);
      }
    }
  }

  if (errors.length) throw new Error(errors.join('\n'));
  console.log(`Setup check passed. Checked ${skills.length} skills and ${pending.size} documents.`);
}

checkSetup().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
