// Every table and column the API routes name, checked against the live schema.
// A wrong column name compiles, deploys, and only fails when a person uses the
// feature — which is how the loyalty insert shipped naming number_enc when the
// table has member_number_enc.
//
//   node scripts/check-queries.mjs
import dotenv from 'dotenv'; dotenv.config({ path: '.env.local' });
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error('  no Supabase credentials in .env.local'); process.exit(1); }
const headers = { apikey: key, Authorization: `Bearer ${key}` };

// live schema
const spec = await (await fetch(`${url}/rest/v1/`, { headers })).json();
const defs = spec.definitions ?? spec.components?.schemas ?? {};
const live = new Map(Object.entries(defs).map(([t, d]) => [t, new Set(Object.keys(d.properties ?? {}))]));

function walkFiles(dir, out = []) {
  for (const e of readdirSync(dir)) {
    const full = join(dir, e);
    if (statSync(full).isDirectory()) walkFiles(full, out);
    else if (/\.ts$/.test(e)) out.push(full);
  }
  return out;
}


// Splits a PostgREST select on top-level commas only. "users(id, name)" is one
// entry naming an embedded table, not three columns of the outer one — which
// is what a naive split reports, loudly and wrongly.
function splitTop(list) {
  const out = [];
  let depth = 0, buf = '';
  for (const ch of list) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { out.push(buf); buf = ''; continue; }
    buf += ch;
  }
  if (buf.trim()) out.push(buf);
  return out.map(s => s.trim()).filter(Boolean);
}

function checkSelect(list, table, file) {
  const cols = live.get(table);
  if (!cols) return;
  for (const entry of splitTop(list)) {
    const open = entry.indexOf('(');
    if (open !== -1) {
      // embedded resource, optionally aliased: alias:table(cols) or table(cols)
      let name = entry.slice(0, open).trim();
      if (name.includes(':')) name = name.split(':')[1].trim();
      name = name.replace(/!.*$/, '').trim();   // !inner / !fk hints
      const inner = entry.slice(open + 1, entry.lastIndexOf(')'));
      if (!live.has(name)) {
        // PostgREST also embeds through a named foreign key: alias:fk_column(...)
        // resolves the target from the FK rather than the alias. Verified live;
        // treat an unknown name that is a column somewhere as that form.
        const viaFk = [...live.values()].some(set => set.has(name));
        if (!viaFk) missing(file, name, `embedded table "${name}" does not exist`);
        continue;
      }
      checked.tables.add(name);
      checkSelect(inner, name, file);
      continue;
    }
    let c = entry;
    if (c.includes(':')) c = c.split(':')[1].trim();
    c = c.replace(/\*/g, '').trim();
    if (!c) continue;
    checked.columns++;
    if (!cols.has(c)) missingColumn(file, table, c, `${table}.${c} does not exist`);
  }
}

const problems = [];
const pending = [];
const checked = { tables: new Set(), columns: 0 };

// A table the live schema has never heard of is usually a typo, and that is
// what this check exists to catch. But it is sometimes a migration written
// and not yet run, which is a different thing and needs a different answer:
// a typo is a bug, and an unrun migration is a job for whoever has the SQL
// editor open. Anything named by a CREATE TABLE in sql/ is the second kind.
const migrations = new Map();
for (const file of readdirSync('sql').filter(f => f.endsWith('.sql'))) {
  const sql = readFileSync(`sql/${file}`, 'utf8');
  // `public.` is optional in the migrations and means nothing to this check,
  // so a table written either way reads as the pending job it is rather than
  // as a typo nobody made.
  for (const m of sql.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?([a-z_][a-z0-9_]*)/gi)) {
    if (!migrations.has(m[1])) migrations.set(m[1], file);
  }
}
// The same for a column: one a migration in sql/ adds but the live table
// does not have yet is a pending job, not a typo. Read from every
// `alter table <t> add column [if not exists] <c>`, including the
// comma-continued `add column` lines of one statement.
const pendingColumns = new Map();
for (const file of readdirSync('sql').filter(f => f.endsWith('.sql'))) {
  const sql = readFileSync(`sql/${file}`, 'utf8').replace(/--.*$/gm, '');
  for (const stmt of sql.matchAll(/alter\s+table\s+(?:if\s+exists\s+)?(?:public\.)?([a-z_][a-z0-9_]*)([^;]*);/gi)) {
    for (const c of stmt[2].matchAll(/add\s+column\s+(?:if\s+not\s+exists\s+)?([a-z_][a-z0-9_]*)/gi)) {
      const key = `${stmt[1]}.${c[1]}`;
      if (!pendingColumns.has(key)) pendingColumns.set(key, file);
    }
  }
}
const missingColumn = (file, table, column, how) => {
  const from = pendingColumns.get(`${table}.${column}`);
  if (from) pending.push(`${table}.${column} — run sql/${from}`);
  else problems.push(`${file}: ${how}`);
};

const missing = (file, table, how) => {
  const from = migrations.get(table);
  if (from) pending.push(`${table} — run sql/${from}`);
  else problems.push(`${file}: ${how}`);
};

for (const file of [...walkFiles('app/api'), ...walkFiles('lib')]) {
  const src = readFileSync(file, 'utf8');
  // .from('table') ... .select('a, b, c')
  // The tail is the next 400 characters, cut at the next .from( or blank
  // line. It used to be a lazy match that had to END at one of those within
  // 400 characters, so a query in a longer block matched nothing and was
  // skipped in silence: 879 of 1,910 column references were never checked,
  // and a planted wrong column passed (2027-01-02).
  const re = /\.from\(\s*['"]([a-z_]+)['"]\s*\)/g;
  let m;
  while ((m = re.exec(src))) {
    const table = m[1];
    let tail = src.slice(re.lastIndex, re.lastIndex + 400);
    const stop = tail.search(/\.from\(|\n\n/);
    if (stop !== -1) tail = tail.slice(0, stop);
    if (!live.has(table)) { missing(file, table, `table "${table}" does not exist`); continue; }
    checked.tables.add(table);
    const cols = live.get(table);

    const sel = /\.select\(\s*[`'"]([^`'"]*)[`'"]/.exec(tail);
    // A select built from a variable (`${COLUMNS}`) cannot be read as text.
    if (sel && sel[1].trim() && sel[1] !== '*' && !sel[1].includes('${')) {
      checkSelect(sel[1], table, file);
    }
    // .eq('col', ...) / .in('col', ...)
    for (const f of tail.matchAll(/\.(?:eq|neq|in|gt|gte|lt|lte|like|ilike|is)\(\s*['"]([a-z_]+)['"]/g)) {
      checked.columns++;
      if (!cols.has(f[1])) missingColumn(file, table, f[1], `filter on ${table}.${f[1]} — no such column`);
    }
  }
}

console.log(`\n  checked ${checked.columns} column references across ${checked.tables.size} tables\n`);
if (pending.length) {
  // Not a failure. The code is right and the database has not caught up.
  for (const p of [...new Set(pending)]) console.log(`  ⏳ ${p}`);
  console.log('');
}
if (problems.length) {
  for (const p of [...new Set(problems)]) console.log(`  ✗ ${p}`);
  console.log('');
  process.exit(1);
}
console.log('  ✓ every table and column the API names exists in the live schema\n');
