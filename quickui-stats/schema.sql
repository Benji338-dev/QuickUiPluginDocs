CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    installation TEXT NOT NULL,
    day TEXT NOT NULL,
    last_seen INTEGER NOT NULL,
    sequence INTEGER NOT NULL,
    closed INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS sessions_day ON sessions(day);
CREATE INDEX IF NOT EXISTS sessions_presence ON sessions(closed, last_seen);
