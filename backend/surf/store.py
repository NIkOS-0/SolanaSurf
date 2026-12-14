from contextlib import contextmanager
import sqlite3
import threading


class Store:
    def __init__(self, path):
        self.lock = threading.RLock()
        self.db = sqlite3.connect(str(path), check_same_thread=False, isolation_level=None)
        self.db.row_factory = sqlite3.Row
        self.db.executescript("""
            PRAGMA journal_mode=WAL;
            PRAGMA foreign_keys=ON;
            CREATE TABLE IF NOT EXISTS nonces(nonce TEXT PRIMARY KEY, pubkey TEXT, message TEXT, expires REAL);
            CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, pubkey TEXT, expires REAL);
            CREATE TABLE IF NOT EXISTS users(username TEXT PRIMARY KEY, password_hash TEXT NOT NULL, created REAL);
            CREATE TABLE IF NOT EXISTS login_failures(username TEXT, at REAL);
            CREATE INDEX IF NOT EXISTS login_failures_user ON login_failures(username, at);
            CREATE TABLE IF NOT EXISTS agents(
                id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, query TEXT NOT NULL,
                interval_min INTEGER NOT NULL, cooldown_min INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1,
                next_run REAL NOT NULL, last_run_at REAL, last_match_count INTEGER NOT NULL DEFAULT 0,
                last_matches TEXT NOT NULL DEFAULT '[]', revision INTEGER NOT NULL DEFAULT 0);
            CREATE INDEX IF NOT EXISTS agents_owner ON agents(owner);
            CREATE TABLE IF NOT EXISTS runs(
                id TEXT PRIMARY KEY, agent_id TEXT REFERENCES agents(id) ON DELETE CASCADE,
                at REAL, status TEXT, match_count INTEGER, detail TEXT, result TEXT);
            CREATE TABLE IF NOT EXISTS devices(token TEXT PRIMARY KEY, owner TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS notifications(
                id TEXT PRIMARY KEY, owner TEXT, agent_id TEXT, pool_address TEXT, at REAL, payload TEXT);
            CREATE INDEX IF NOT EXISTS notifications_owner ON notifications(owner, at);
            CREATE TABLE IF NOT EXISTS cooldowns(
                agent_id TEXT REFERENCES agents(id) ON DELETE CASCADE, pool TEXT, at REAL,
                PRIMARY KEY(agent_id,pool));
            CREATE TABLE IF NOT EXISTS deliveries(
                id TEXT PRIMARY KEY, notification_id TEXT REFERENCES notifications(id) ON DELETE CASCADE,
                token TEXT, state TEXT, ticket TEXT, attempts INTEGER DEFAULT 0, next_try REAL,
                UNIQUE(notification_id,token));
        """)
        with self.transaction() as db:
            columns = {r["name"] for r in db.execute("PRAGMA table_info(agents)")}
            if "push_enabled" not in columns:
                db.execute("ALTER TABLE agents ADD COLUMN push_enabled INTEGER NOT NULL DEFAULT 1")

            if "baseline_ready" not in columns:
                db.execute("ALTER TABLE agents ADD COLUMN baseline_ready INTEGER NOT NULL DEFAULT 0")
                # An empty match set may be a new query awaiting its first run.
                db.execute("UPDATE agents SET baseline_ready=1 WHERE last_matches <> '[]'")
            db.execute("UPDATE agents SET cooldown_min=1 WHERE cooldown_min<1")

    @contextmanager
    def transaction(self):
        with self.lock:
            self.db.execute("BEGIN IMMEDIATE")
            try:
                yield self.db
                self.db.execute("COMMIT")
            except BaseException:
                self.db.execute("ROLLBACK")
                raise

    def rows(self, sql, args=()):
        with self.lock:
            return [dict(r) for r in self.db.execute(sql, args).fetchall()]
