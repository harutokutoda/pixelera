//! Pixelera progress support. Copy this file to `src-tauri/src/pixelera.rs`.
//!
//! If the player does not have Pixelera, `connect` returns `None`
//! and the game writes nothing.
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use rusqlite::{params, Connection, OpenFlags, OptionalExtension, Params};

#[derive(Clone)]
pub struct Pixelera {
    db: Arc<Mutex<Connection>>,
    game: Arc<str>,
}

fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

#[allow(dead_code)] // A game does not have to use every method.
impl Pixelera {
    /// `game_id` must match the game's "id" in Pixelera's games.json.
    pub fn connect(game_id: &str) -> Option<Self> {
        let path = PathBuf::from(std::env::var_os("APPDATA")?)
            .join("Pixelera")
            .join("pixelera.db");
        // No CREATE flag: only the launcher may create the database.
        let db = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_WRITE).ok()?;
        db.busy_timeout(Duration::from_secs(2)).ok()?;
        let version: i64 = db.query_row("PRAGMA user_version", [], |r| r.get(0)).ok()?;
        if version != 1 {
            return None;
        }
        let session = Self::session(&db, game_id)?;
        let pixelera = Pixelera {
            db: Arc::new(Mutex::new(db)),
            game: game_id.into(),
        };
        pixelera.track_playtime(session);
        Some(pixelera)
    }

    // Reuses the launcher's session, so playtime is not counted twice.
    fn session(db: &Connection, game: &str) -> Option<i64> {
        let from_launcher = std::env::var("PIXELERA_SESSION")
            .ok()
            .and_then(|v| v.parse::<i64>().ok());
        if let Some(id) = from_launcher {
            let found = db
                .query_row(
                    "SELECT id FROM sessions WHERE id = ?1 AND game_id = ?2",
                    params![id, game],
                    |r| r.get(0),
                )
                .optional()
                .ok()?;
            if found.is_some() {
                return found;
            }
        }
        db.execute(
            "INSERT INTO sessions(game_id, started, last_seen) VALUES(?1, ?2, ?2)",
            params![game, now()],
        )
        .ok()?;
        Some(db.last_insert_rowid())
    }

    // Progress is a bonus: a failed write must never stop the game.
    fn write(&self, sql: &str, values: impl Params) {
        if let Ok(db) = self.db.lock() {
            let _ = db.execute(sql, values);
        }
    }

    fn track_playtime(&self, session: i64) {
        let pixelera = self.clone();
        thread::spawn(move || {
            let mut played = Duration::ZERO;
            let mut last = Instant::now();
            loop {
                thread::sleep(Duration::from_secs(5));
                // Capped so that time the computer spent asleep is not counted.
                played += last.elapsed().min(Duration::from_secs(10));
                last = Instant::now();
                pixelera.write(
                    "UPDATE sessions SET seconds = MAX(seconds, ?1), last_seen = ?2 WHERE id = ?3",
                    params![played.as_secs() as i64, now(), session],
                );
            }
        });
    }

    /// Keeps the highest score.
    pub fn score(&self, score: i64) {
        self.write(
            "INSERT INTO scores(game_id, board, best, updated) VALUES(?1, 'main', ?2, ?3)
             ON CONFLICT(game_id, board) DO UPDATE SET
             best = MAX(best, excluded.best), updated = excluded.updated",
            params![&*self.game, score, now()],
        );
    }

    /// Lists an achievement, locked until `unlock` is called. Safe to call on every start.
    pub fn add_achievement(&self, id: &str, name: &str, description: &str) {
        self.write(
            "INSERT INTO achievements(game_id, id, name, description) VALUES(?1, ?2, ?3, ?4)
             ON CONFLICT(game_id, id) DO UPDATE SET
             name = excluded.name, description = excluded.description",
            params![&*self.game, id, name, description],
        );
    }

    pub fn unlock(&self, id: &str) {
        self.write(
            "UPDATE achievements SET unlocked_at = ?3
             WHERE game_id = ?1 AND id = ?2 AND unlocked_at IS NULL",
            params![&*self.game, id, now()],
        );
    }

    /// Adds to a running total, such as jumps or games played.
    pub fn add_stat(&self, key: &str, amount: i64) {
        self.write(
            "INSERT INTO stats(game_id, key, value) VALUES(?1, ?2, ?3)
             ON CONFLICT(game_id, key) DO UPDATE SET value = value + excluded.value",
            params![&*self.game, key, amount],
        );
    }

    /// Keeps a backup copy of the game's save.
    pub fn save(&self, slot: &str, data: &str) {
        self.write(
            "INSERT INTO saves(game_id, slot, data, updated) VALUES(?1, ?2, ?3, ?4)
             ON CONFLICT(game_id, slot) DO UPDATE SET
             data = excluded.data, updated = excluded.updated",
            params![&*self.game, slot, data, now()],
        );
    }

    pub fn load(&self, slot: &str) -> Option<String> {
        self.try_load(slot).ok().flatten()
    }

    /// Like `load`, but says when the backup could not be read.
    /// `Ok(None)` means there is no backup. After an `Err`, do not call `save` yet,
    /// or a new install could replace a good backup with an empty one.
    pub fn try_load(&self, slot: &str) -> Result<Option<String>, String> {
        let db = self.db.lock().map_err(|e| e.to_string())?;
        db.query_row(
            "SELECT data FROM saves WHERE game_id = ?1 AND slot = ?2",
            params![&*self.game, slot],
            |r| r.get(0),
        )
        .optional()
        .map_err(|e| e.to_string())
    }
}
