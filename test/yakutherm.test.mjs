import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const root = new URL('../', import.meta.url);
const read = name => readFileSync(new URL(name, root), 'utf8');
const { solve, props, expansion, saturation, Tsat } = runInNewContext(
  read('if97.js') + '\n' + read('equipos-modelo.js') + `
    ({ solve: createEquipmentModel({ props, full, solvePX, Tsat, satProps, rg, PC, TC }),
      props, expansion, saturation: satProps, Tsat })
  `
);
const rankine = {
  presionCondensador: .1, presionCaldera: 150, modoVapor: 'temperatura', temperaturaVapor: 560,
  eficienciaBomba: 85, eficienciaTurbina: 89
};
const variants = [
  { variante: 'simple' },
  { variante: 'recalentamiento', presionRecalentamiento: 30, modoRecalentamiento: 'temperatura',
    temperaturaRecalentamiento: 550, eficienciaTurbinaBaja: 88 },
  { variante: 'regenerativo_abierto', presionExtraccion: 6, eficienciaBombaCondensado: 82 },
  { variante: 'regenerativo_cerrado', presionExtraccion: 6, aproximacionTermica: 4 }
];
const value = (result, label) => result.metrics.find(item => item.label === label).value;
const near = (actual, expected, tolerance = 1e-6) => {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} ≠ ${expected}`);
};

test('Valores de referencia IAPWS y límite de región 5', () => {
  near(props(300, 3).h, 115.331273);
  near(props(1500, .5).h, 5219.76855, 1e-5);
  assert.ok(Number.isFinite(props(2273.15, 50).h));
  assert.throws(() => props(1573.15, 60), /50 MPa/);
  assert.throws(() => props(2273.16, 50), /2000 °C/);
});

test('Turbina, bomba, caldera y condensador en sus límites', () => {
  const turbine = expansion(100, .001, .87, 1073.15);
  near(turbine.wr, .87 * turbine.ws);
  assert.throws(() => expansion(100.01, .001, .87, 1073.15), /1000 bar/);
  assert.throws(() => expansion(1, .01, .85, Tsat(1)), /calidad/);
  const pump = solve('bomba', { presionEntrada: 1, presionSalida: 1000, modoEntrada: 'entalpia',
    entalpiaEntrada: props(303.15, .1).h, eficiencia: 85 });
  near(value(pump, 'Trabajo real consumido') * .85, value(pump, 'Trabajo ideal consumido'));
  const boiler = { presionOperacion: 1000, modoEntrada: 'temperatura', temperaturaEntrada: 100,
    modoSalida: 'temperatura', temperaturaSalida: 800 };
  near(value(solve('caldera', boiler), 'Calor suministrado'), props(1073.15, 100).h - props(373.15, 100).h);
  assert.throws(() => solve('caldera', { ...boiler, temperaturaSalida: 801 }), /800/);
  const condenser = { presionOperacion: 210, modoEntrada: 'temperatura', temperaturaEntrada: 430, modoSalida: 'saturado' };
  near(value(solve('condensador', condenser), 'Calor rechazado'), props(703.15, 21).h - saturation(Tsat(21)).f.h);
  assert.throws(() => solve('condensador', { ...condenser, presionOperacion: 220.64 }), /220,64/);
});

for (const variant of variants) {
  test(`Balance y potencia de Rankine ${variant.variante}`, () => {
    const config = { ...rankine, ...variant, modoCarga: 'potencia', potenciaNeta: 80000 };
    const result = solve('rankine', config);
    assert.deepEqual(result.metrics, solve('rankine', config, false).metrics);
    for (const branch of ['ideal', 'real']) {
      const work = value(result, 'Trabajo neto ' + branch);
      near(value(result, 'Calor suministrado ' + branch) - value(result, 'Calor rechazado ' + branch), work);
      near(value(result, 'Caudal requerido ' + branch) * work, 80000);
      if (variant.presionExtraccion) {
        const y = result.balances[branch].fraccionExtraccion;
        assert.ok(y > 0 && y < 1);
        near(value(result, 'Vapor extraído ' + branch), 100 * y);
      }
    }
    assert.ok(result.paths.every(path => path.states.every(state => [state.h, state.s, state.v].every(Number.isFinite))));
  });
}

test('Rankine acepta la frontera de alta presión y rechaza combinaciones incompatibles', () => {
  assert.ok(value(solve('rankine', { ...rankine, presionCaldera: 1000, temperaturaVapor: 800,
    presionCondensador: .01 }), 'Trabajo neto real') > 0);
  assert.throws(() => solve('rankine', { ...rankine, presionCaldera: 1001 }), /1000/);
  assert.throws(() => solve('rankine', { ...rankine, ...variants[2], presionExtraccion: .1 }), /extracción/);
  assert.throws(() => solve('rankine', { ...rankine, ...variants[1], presionRecalentamiento: 150 }), /recalentamiento/);
});

test('Servidor publicado: rutas, origen, estado de IA y archivos privados', { timeout: 12000 }, async t => {
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  await new Promise(resolve => probe.close(resolve));
  const host = 'yakutherm.example';
  const origin = 'https://' + host;
  const child = spawn(process.execPath, ['server.mjs'], {
    cwd: root, env: { ...process.env, PORT: String(port), BIND_ADDRESS: '127.0.0.1',
      PUBLIC_ORIGIN: origin, GEMINI_API_KEY: '' }, stdio: ['ignore', 'pipe', 'inherit']
  });
  t.after(() => child.kill());
  await Promise.race([
    once(child.stdout, 'data'),
    once(child, 'exit').then(([code]) => { throw Error('El servidor terminó con código ' + code); })
  ]);
  const get = (path, { method = 'GET', ...headers } = {}) => new Promise((resolve, reject) => {
    request({ host: '127.0.0.1', port, path, method, headers: { Host: host, ...headers } }, res => {
      res.setEncoding('utf8');
      let body = '';
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    }).on('error', reject).end();
  });
  assert.equal((await get('/')).status, 200);
  assert.match((await get('/yaku-ai')).body, /Ciclo Rankine ideal y real/);
  assert.match((await get('/diagramas-worker.js')).headers['content-type'], /javascript/);
  for (const path of ['/.env', '/.env.example', '/server.mjs', '/test/yakutherm.test.mjs']) {
    assert.equal((await get(path)).status, 404);
  }
  assert.equal((await get('/', { Host: 'otro.example' })).status, 403);
  assert.equal((await get('/api/yaku/status', { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  assert.equal((await get('/api/yaku', { method: 'POST', Origin: 'https://otro.example',
    'Content-Type': 'application/json' })).status, 403);
  assert.equal((await get('/api/yaku', { method: 'POST', Origin: origin,
    'Content-Type': 'application/json' })).status, 503);
  const status = await get('/api/yaku/status');
  assert.equal(JSON.parse(status.body).configured, false);
  assert.equal(status.headers['set-cookie'], undefined);
});
