// Compara la simulación C++ con la versión web, nave a nave.
// Uso: node compare.mjs [segundos] [segundos mínimos de coincidencia], tras compilar gi_tests
// Las últimas cifras de sin/cos/pow varían entre compiladores y la batalla acaba amplificándolas,
// por eso se exige coincidencia durante un tramo y no hasta el final.
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const [secs = '240', min = '120'] = process.argv.slice(2);
const bin = fileURLToPath(new URL(`./build/gi_tests${process.platform === 'win32' ? '.exe' : ''}`, import.meta.url));
const js = fileURLToPath(new URL('./trace.mjs', import.meta.url));
const run = (cmd, args) => new Promise((ok, fail) => execFile(cmd, args, { maxBuffer: 1 << 28 }, (e, out) => (e ? fail(e) : ok(out.trim().split('\n')))));

let bad = false;
await Promise.all([1, 2, 3, 4].map(async (seed) => {
  const [a, b] = await Promise.all([run(process.execPath, [js, seed, secs]), run(bin, ['trace', seed, secs])]);
  let t = 0, max = 0, split = null;
  for (let i = 0; i < Math.max(a.length, b.length) && split === null; i++) {
    const p = (a[i] ?? '').split(' '), q = (b[i] ?? '').split(' ');
    if (p[0] === 'T') t = Number(p[1]);
    const d = p.length === q.length ? Math.max(...p.map((x, k) => (x === q[k] ? 0 : Math.abs(x - q[k])))) : Infinity;
    if (d < 0.01) max = Math.max(max, d);
    else split = t;
  }
  const ok = split === null || split >= Number(min);
  bad ||= !ok;
  console.log(`${ok ? 'ok   ' : 'FALLO'} semilla ${seed}: ${split === null ? `coincide los ${secs} s` : `coincide hasta el segundo ${split}`} (diferencia máxima ${max.toExponential(1)})`);
}));
process.exitCode = bad ? 1 : 0;
