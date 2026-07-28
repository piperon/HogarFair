// Smoke test E2E contra el servidor real (SQLite en /tmp). Node 20+.
const BASE = process.env.BASE || 'http://localhost:3000';
let pass = 0, fail = 0;
const ok = (c, m) => { c ? (pass++, console.log('✓ ' + m)) : (fail++, console.log('✗ ' + m)); };

async function call(method, path, body, token) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = 'Bearer ' + token;
  const r = await fetch(BASE + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => null);
  return { status: r.status, d };
}

// esperar a que arranque
for (let i = 0; i < 30; i++) {
  try { const r = await fetch(BASE + '/api/health'); if (r.ok) break; } catch {}
  await new Promise((s) => setTimeout(s, 300));
}

// --- Auth: registro de dos usuarios ---
const uniq = Date.now();
const u1 = await call('POST', '/api/auth/register', { username: 'ana' + uniq, email: `ana${uniq}@x.com`, password: 'secret123' });
ok(u1.status === 201 && u1.d.token, 'registro usuario 1');
const u2 = await call('POST', '/api/auth/register', { username: 'leo' + uniq, email: `leo${uniq}@x.com`, password: 'secret123' });
ok(u2.status === 201 && u2.d.token, 'registro usuario 2');

// contraseña corta rechazada
const bad = await call('POST', '/api/auth/register', { username: 'x', email: 'x@x.com', password: '123' });
ok(bad.status === 400, 'rechaza contraseña < 6');

// login con credenciales incorrectas
const wrong = await call('POST', '/api/auth/login', { identifier: 'ana' + uniq, password: 'nope' });
ok(wrong.status === 401, 'rechaza login incorrecto');

// --- Hogar: crear + siembra de tareas por defecto ---
let t1 = u1.d.token;
const house = await call('POST', '/api/household', { name: 'Casa Test' }, t1);
ok(house.status === 201 && house.d.household.invite_code, 'crea hogar con código de invitación');
t1 = house.d.token; // token nuevo con household_id
const code = house.d.household.invite_code;

const tasks0 = await call('GET', '/api/tasks', null, t1);
ok(tasks0.d.tasks.length === 12, 'siembra 12 tareas por defecto (got ' + tasks0.d.tasks.length + ')');
ok(tasks0.d.tasks.every((t) => t.pending), 'todas las tareas inician pendientes');

// --- Segundo usuario se une (regla de 2) ---
let t2 = u2.d.token;
const join = await call('POST', '/api/household/join', { invite_code: code }, t2);
ok(join.status === 200 && join.d.members.length === 2, 'usuario 2 se une (2 miembros)');
t2 = join.d.token;

// tercer usuario NO puede unirse
const u3 = await call('POST', '/api/auth/register', { username: 'eva' + uniq, email: `eva${uniq}@x.com`, password: 'secret123' });
const join3 = await call('POST', '/api/household/join', { invite_code: code }, u3.d.token);
ok(join3.status === 409, 'rechaza tercer miembro (límite 2)');

// --- Completar tareas + balance 50/50 ---
const bano = tasks0.d.tasks.find((t) => t.title === 'Limpiar el baño'); // 10 pts
const basura = tasks0.d.tasks.find((t) => t.title === 'Sacar la basura'); // 2 pts
const c1 = await call('POST', `/api/tasks/${bano.id}/complete`, null, t1);   // ana +10
const c2 = await call('POST', `/api/tasks/${basura.id}/complete`, null, t2); // leo +2
ok(c1.status === 200 && c2.status === 200, 'completa tareas sin body (empty JSON OK)');

const bal = await call('GET', '/api/tasks/balance', null, t1);
ok(bal.d.total_points === 12, 'balance suma 12 pts');
const ana = bal.d.members.find((m) => m.username.startsWith('ana'));
ok(ana.points === 10 && ana.share === 83, 'ana 10 pts = 83% (got ' + ana.share + '%)');

// tarea 'none' completada desaparece de pendientes; recurrente sigue tras completar
const afterComplete = await call('GET', '/api/tasks', null, t1);
const banoAfter = afterComplete.d.tasks.find((t) => t.id === bano.id);
ok(banoAfter.pending === false, 'tarea semanal recién completada ya no está pendiente');
ok(banoAfter.last_completed_by.startsWith('ana'), 'registra quién la completó');

// editor de pesos
const edit = await call('PATCH', `/api/tasks/${basura.id}`, { points: 7 }, t2);
ok(edit.status === 200 && edit.d.task.points === 7, 'edita peso de tarea (2 -> 7)');

// historial
const hist = await call('GET', '/api/tasks/history', null, t1);
ok(hist.d.history.length === 2, 'historial con 2 completados');

// --- Compras: auto-categorización + historial ---
const add1 = await call('POST', '/api/shopping', { name: 'Leche' }, t1);
ok(add1.d.item.category === 'frescos', 'Leche -> frescos (auto)');
const add2 = await call('POST', '/api/shopping', { name: 'Detergente' }, t2);
ok(add2.d.item.category === 'limpieza', 'Detergente -> limpieza (auto)');
const add3 = await call('POST', '/api/shopping', { name: 'Arroz' }, t1);
ok(add3.d.item.category === 'despensa', 'Arroz -> despensa (auto)');

const list = await call('GET', '/api/shopping', null, t2);
ok(list.d.items.length === 3, 'lista compartida entre la pareja (3 ítems)');

// marcar comprado
await call('PATCH', `/api/shopping/${add1.d.item.id}`, { checked: true }, t2);
const list2 = await call('GET', '/api/shopping', null, t1);
ok(list2.d.items.find((i) => i.id === add1.d.item.id).checked === 1, 'marca ítem como comprado');

// historial rápido
const shist = await call('GET', '/api/shopping/history', null, t1);
ok(shist.d.history.length >= 3, 'historial de compras para re-agregar');

// aislamiento entre hogares: usuario sin hogar no ve tareas
const noHouse = await call('GET', '/api/tasks', null, u3.d.token);
ok(noHouse.status === 400, 'usuario sin hogar no accede a tareas');

console.log(`\n=== ${pass} pasadas, ${fail} fallidas ===`);
process.exit(fail === 0 ? 0 : 1);
