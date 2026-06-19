const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const DB_PATH = path.join(__dirname, 'chat.db');

const db = new sqlite3.Database(DB_PATH, (err) => {
    if (err) {
        console.error('Error opening database:', err.message);
    } else {
        console.log('Connected to SQLite database');
        initializeDatabase();
    }
});

function initializeDatabase() {
    // Serialize database operations
    db.serialize(() => {
        // Create users table
        db.run(`
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `, (err) => {
            if (err) console.error('Error creating users table:', err);
        });

        // Create rooms table
        db.run(`
            CREATE TABLE IF NOT EXISTS rooms (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT UNIQUE NOT NULL,
                description TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `, (err) => {
            if (err) console.error('Error creating rooms table:', err);
        });

        // Create room_messages table for multi-room support
        db.run(`
            CREATE TABLE IF NOT EXISTS room_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                room_id INTEGER NOT NULL,
                user_id INTEGER NOT NULL,
                username TEXT NOT NULL,
                content TEXT NOT NULL,
                timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (room_id) REFERENCES rooms(id),
                FOREIGN KEY (user_id) REFERENCES users(id)
            )
        `, (err) => {
            if (err) console.error('Error creating room_messages table:', err);
        });

        // Create messages table
        db.run(`
            CREATE TABLE IF NOT EXISTS messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                username TEXT NOT NULL,
                content TEXT NOT NULL,
                timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id)
            )
        `, (err) => {
            if (err) console.error('Error creating messages table:', err);
        });

        // Create default room
        db.run(`INSERT OR IGNORE INTO rooms (name, description) VALUES (?, ?)`, 
            ['general', 'General chat room'], (err) => {
                if (err) console.error('Error inserting default room:', err);
                else console.log('Database initialized successfully');
            });
    });
}

// Database operations
const dbOps = {
    createUser: (username) => {
        return new Promise((resolve, reject) => {
            db.run('INSERT INTO users (username) VALUES (?)', [username], function(err) {
                if (err) {
                    if (err.message.includes('UNIQUE')) {
                        reject(new Error('Username already taken'));
                    } else {
                        reject(err);
                    }
                } else {
                    resolve(this.lastID);
                }
            });
        });
    },

    getUserByUsername: (username) => {
        return new Promise((resolve, reject) => {
            db.get('SELECT * FROM users WHERE username = ?', [username], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });
    },

    saveMessage: (userId, username, content, roomId = 1) => {
        return new Promise((resolve, reject) => {
            db.run(
                'INSERT INTO room_messages (room_id, user_id, username, content) VALUES (?, ?, ?, ?)',
                [roomId, userId, username, content],
                function(err) {
                    if (err) reject(err);
                    else resolve(this.lastID);
                }
            );
        });
    },

    getMessages: (roomId = 1, limit = 50) => {
        return new Promise((resolve, reject) => {
            db.all(
                `SELECT * FROM room_messages WHERE room_id = ? ORDER BY timestamp DESC LIMIT ?`,
                [roomId, limit],
                (err, rows) => {
                    if (err) reject(err);
                    else resolve(rows ? rows.reverse() : []);
                }
            );
        });
    },

    getRooms: () => {
        return new Promise((resolve, reject) => {
            db.all('SELECT * FROM rooms ORDER BY created_at', (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });
    },

    createRoom: (name, description) => {
        return new Promise((resolve, reject) => {
            db.run(
                'INSERT INTO rooms (name, description) VALUES (?, ?)',
                [name, description],
                function(err) {
                    if (err) {
                        if (err.message.includes('UNIQUE')) {
                            reject(new Error('Room already exists'));
                        } else {
                            reject(err);
                        }
                    } else {
                        resolve(this.lastID);
                    }
                }
            );
        });
    }
};

module.exports = { db, dbOps };
