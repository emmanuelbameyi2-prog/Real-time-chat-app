const express = require('express');
const http = require('http');
const socketIO = require('socket.io');
const cors = require('cors');
const path = require('path');
const { dbOps } = require('./database');

const app = express();
const server = http.createServer(app);
const io = socketIO(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Routes
app.get('/', (req, res) => {
    // Serve the frontend from the public folder on production platforms
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/api/rooms', async (req, res) => {
    try {
        const rooms = await dbOps.getRooms();
        res.json(rooms);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// WebSocket Events
let onlineUsers = new Map(); // Map of socketId -> { userId, username, roomId }

io.on('connection', (socket) => {
    console.log('New user connected:', socket.id);

    // User joins
    socket.on('join', async (data) => {
        const { username, roomId } = data;
        
        try {
            let user = await dbOps.getUserByUsername(username);
            if (!user) {
                user = { id: await dbOps.createUser(username), username };
            }

            onlineUsers.set(socket.id, { 
                userId: user.id, 
                username: user.username, 
                roomId: roomId || 1 
            });

            socket.join(`room-${roomId || 1}`);

            // Get previous messages
            const messages = await dbOps.getMessages(roomId || 1);
            socket.emit('load-messages', messages);

            // Notify others
            io.to(`room-${roomId || 1}`).emit('user-joined', {
                username: user.username,
                onlineCount: onlineUsers.size
            });

            // Send online users list
            io.to(`room-${roomId || 1}`).emit('online-users', Array.from(onlineUsers.values())
                .filter(u => u.roomId === (roomId || 1))
                .map(u => u.username));

        } catch (err) {
            socket.emit('error', { message: err.message });
        }
    });

    // Send message
    socket.on('send-message', async (data) => {
        const { content } = data;
        const userInfo = onlineUsers.get(socket.id);

        if (!userInfo) {
            socket.emit('error', { message: 'Not joined' });
            return;
        }

        try {
            await dbOps.saveMessage(userInfo.userId, userInfo.username, content, userInfo.roomId);

            io.to(`room-${userInfo.roomId}`).emit('receive-message', {
                id: Date.now(),
                username: userInfo.username,
                content: content,
                timestamp: new Date().toLocaleTimeString('en-US', { 
                    hour: '2-digit', 
                    minute: '2-digit',
                    hour12: true 
                })
            });
        } catch (err) {
            socket.emit('error', { message: err.message });
        }
    });

    // Switch room
    socket.on('switch-room', async (data) => {
        const { roomId } = data;
        const userInfo = onlineUsers.get(socket.id);

        if (!userInfo) return;

        const oldRoom = userInfo.roomId;
        socket.leave(`room-${oldRoom}`);

        userInfo.roomId = roomId;
        socket.join(`room-${roomId}`);

        try {
            const messages = await dbOps.getMessages(roomId);
            socket.emit('load-messages', messages);

            io.to(`room-${roomId}`).emit('user-joined', {
                username: userInfo.username,
                onlineCount: onlineUsers.size
            });

            io.to(`room-${roomId}`).emit('online-users', Array.from(onlineUsers.values())
                .filter(u => u.roomId === roomId)
                .map(u => u.username));
        } catch (err) {
            socket.emit('error', { message: err.message });
        }
    });

    // Typing indicator
    socket.on('typing', () => {
        const userInfo = onlineUsers.get(socket.id);
        if (userInfo) {
            socket.to(`room-${userInfo.roomId}`).emit('user-typing', userInfo.username);
        }
    });

    socket.on('stop-typing', () => {
        const userInfo = onlineUsers.get(socket.id);
        if (userInfo) {
            socket.to(`room-${userInfo.roomId}`).emit('user-stop-typing', userInfo.username);
        }
    });

    // Disconnect
    socket.on('disconnect', () => {
        const userInfo = onlineUsers.get(socket.id);
        if (userInfo) {
            onlineUsers.delete(socket.id);
            io.to(`room-${userInfo.roomId}`).emit('user-left', {
                username: userInfo.username,
                onlineCount: onlineUsers.size
            });

            io.to(`room-${userInfo.roomId}`).emit('online-users', Array.from(onlineUsers.values())
                .filter(u => u.roomId === userInfo.roomId)
                .map(u => u.username));
        }
        console.log('User disconnected:', socket.id);
    });

    // Create room
    socket.on('create-room', async (data) => {
        const { name, description } = data;
        try {
            const roomId = await dbOps.createRoom(name, description);
            io.emit('room-created', { id: roomId, name, description });
        } catch (err) {
            socket.emit('error', { message: err.message });
        }
    });
});

server.listen(PORT, () => {
    console.log(`Chat server running on http://localhost:${PORT}`);
});
