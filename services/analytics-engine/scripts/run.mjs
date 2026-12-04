// Ejecuta un módulo de Python del venv local de forma portable (Windows/Linux/macOS).
// Uso: node scripts/run.mjs <modulo> [args...]   p. ej. node scripts/run.mjs pytest
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const python =
  process.platform === 'win32'
    ? join(root, '.venv', 'Scripts', 'python.exe')
    : join(root, '.venv', 'bin', 'python');

if (!existsSync(python)) {
  console.error(
    'No existe el entorno virtual del motor. Créalo con:\n' +
      '  py -3.14 -m venv .venv  (Windows)  |  python3.14 -m venv .venv\n' +
      '  .venv/Scripts/python -m pip install -e ".[dev,ml]"',
  );
  process.exit(1);
}

const [module, ...args] = process.argv.slice(2);
const result = spawnSync(python, ['-m', module, ...args], { cwd: root, stdio: 'inherit' });
process.exit(result.status ?? 1);
