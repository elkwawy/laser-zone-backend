#!/usr/bin/env node
/**
 * Local PostgreSQL for Laser Zoom, via the `embedded-postgres` npm package
 * (real PostgreSQL binaries, no Docker / no system install needed).
 *
 *   npm run db:start    initialise (first time) + start, stays in foreground
 *   npm run db:stop     stop the running cluster
 *   npm run db:status   check whether it answers on the port
 *
 * Data lives in ./.pgdata, port 5433, database laser_zoom, user laser.
 * Override with PGPORT / PGUSER / PGPASSWORD / PGDATABASE in .env.
 *
 * Root note: PostgreSQL refuses to run as root. On this VM everything runs
 * as root, so when started as root this script re-executes itself as the
 * `postgres` system user (creating it if needed) and fixes the minimum
 * directory permissions for that user to reach .pgdata and the binaries.
 * On a normal developer machine (non-root) none of that happens.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(rootDir, '.env') });

const PORT = Number(process.env.PGPORT || 5433);
const USER = process.env.PGUSER || 'laser';
const PASSWORD = process.env.PGPASSWORD || 'laser123';
const DATABASE = process.env.PGDATABASE || 'laser_zoom';
const DATA_DIR = path.join(rootDir, '.pgdata');
const cmd = process.argv[2] || 'start';

function reexecAsPostgresIfRoot() {
  const isRoot = typeof process.getuid === 'function' && process.getuid() === 0;
  if (!isRoot || process.env.LZ_DB_REEXEC === '1') return false;

  // Make sure the postgres user exists.
  if (spawnSync('id', ['postgres'], { stdio: 'ignore' }).status !== 0) {
    spawnSync('useradd', ['--system', '--create-home', '--shell', '/bin/sh', 'postgres'], {
      stdio: 'inherit',
    });
  }
  // Traverse permission on every ancestor of the backend folder, read/exec
  // on the embedded binaries + this script's dependencies, ownership of data.
  const ancestors = [];
  let dir = rootDir;
  while (dir !== path.dirname(dir)) {
    ancestors.push(dir);
    dir = path.dirname(dir);
  }
  spawnSync('chmod', ['o+x', ...ancestors]);
  spawnSync('chmod', ['a+x', path.join(rootDir, 'node_modules')]);
  // The postgres user must read the embedded-postgres package and its deps.
  // Doing the whole node_modules once (marker file) is simpler and robust.
  const marker = path.join(rootDir, 'node_modules', '.lz-readable');
  if (!existsSync(marker)) {
    spawnSync('chmod', ['-R', 'a+rX', path.join(rootDir, 'node_modules')]);
    spawnSync('touch', [marker]);
  }
  spawnSync('chmod', ['a+rX', path.join(rootDir, 'scripts'), path.join(rootDir, 'scripts', 'db.mjs')]);
  spawnSync('chmod', ['a+r', path.join(rootDir, 'package.json')]);
  if (existsSync(path.join(rootDir, '.env'))) spawnSync('chmod', ['a+r', path.join(rootDir, '.env')]);
  mkdirSync(DATA_DIR, { recursive: true });
  spawnSync('chown', ['-R', 'postgres:postgres', DATA_DIR]);

  console.log('[db] running as root — re-executing as the postgres user (PostgreSQL refuses root)');
  const child = spawn(
    'runuser',
    ['-u', 'postgres', '--', 'env', `HOME=${DATA_DIR}`, 'LZ_DB_REEXEC=1', process.execPath, fileURLToPath(import.meta.url), cmd],
    { stdio: 'inherit', env: process.env },
  );
  const forward = (sig) => () => child.kill(sig);
  process.on('SIGINT', forward('SIGINT'));
  process.on('SIGTERM', forward('SIGTERM'));
  child.on('exit', (code, signal) => process.exit(signal ? 1 : code ?? 0));
  return true;
}

function portOpen() {
  return new Promise((resolve) => {
    const sock = net.connect({ host: '127.0.0.1', port: PORT });
    sock.once('connect', () => { sock.destroy(); resolve(true); });
    sock.once('error', () => resolve(false));
    sock.setTimeout(1500, () => { sock.destroy(); resolve(false); });
  });
}

async function main() {
  if (reexecAsPostgresIfRoot()) return;

  const { default: EmbeddedPostgres } = await import('embedded-postgres');
  const pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: USER,
    password: PASSWORD,
    port: PORT,
    persistent: true,
    initdbFlags: ['--encoding=UTF8', '--locale=C.utf8'],
    onLog: (m) => { if (process.env.LZ_DB_VERBOSE) console.log(m); },
    onError: (m) => console.error(m),
  });

  if (cmd === 'status') {
    const up = await portOpen();
    console.log(up ? `[db] PostgreSQL is UP on port ${PORT}` : `[db] PostgreSQL is DOWN (port ${PORT})`);
    process.exit(up ? 0 : 1);
  }

  if (cmd === 'stop') {
    if (!(await portOpen())) {
      console.log('[db] not running — nothing to stop');
      return;
    }
    // embedded-postgres stop() only kills its own child process, so from a
    // separate terminal use pg_ctl against the data directory instead.
    const platform = `${process.platform}-${process.arch}`;
    const pgCtl = path.join(
      rootDir, 'node_modules', '@embedded-postgres', platform, 'native', 'bin', 'pg_ctl',
    );
    if (existsSync(pgCtl)) {
      const res = spawnSync(pgCtl, ['-D', DATA_DIR, '-m', 'fast', '-w', 'stop'], {
        stdio: 'inherit',
      });
      if (res.status !== 0) {
        console.error('[db] pg_ctl stop failed');
        process.exit(1);
      }
    } else {
      await pg.stop();
    }
    console.log('[db] stopped');
    return;
  }

  if (cmd !== 'start') {
    console.error(`Unknown command "${cmd}". Use: start | stop | status`);
    process.exit(1);
  }

  if (await portOpen()) {
    console.log(`[db] already running on port ${PORT} — leaving it up`);
    return;
  }

  if (!existsSync(path.join(DATA_DIR, 'PG_VERSION'))) {
    console.log(`[db] initialising new cluster in ${DATA_DIR}`);
    mkdirSync(DATA_DIR, { recursive: true });
    await pg.initialise();
  }
  await pg.start();
  try {
    await pg.createDatabase(DATABASE);
    console.log(`[db] created database ${DATABASE}`);
  } catch {
    // already exists — fine
  }
  console.log(`[db] PostgreSQL ready: postgresql://${USER}:****@localhost:${PORT}/${DATABASE}`);
  console.log('[db] foreground process — Ctrl+C or `npm run db:stop` to stop');

  let stopping = false;
  const shutdown = async () => {
    if (stopping) return;
    stopping = true;
    try { await pg.stop(); } catch { /* already down */ }
    console.log('[db] stopped');
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  // If the cluster is stopped from another terminal (db:stop), exit too.
  setInterval(async () => {
    if (!stopping && !(await portOpen())) {
      console.log('[db] cluster stopped externally — exiting');
      process.exit(0);
    }
  }, 3000).unref();
  // Keep the process alive.
  setInterval(() => {}, 1 << 30);
}

main().catch((err) => {
  console.error('[db] failed:', err?.message || err);
  process.exit(1);
});
