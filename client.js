// ===== CONFIGURATION =====
const SOCKET_URL = window.location.origin;
let socket = null;
let currentUser = null;
let currentRoom = 1;
let typingTimeout = null;
let onlineUsers = new Set();

// ===== DOM ELEMENTS =====
const authModal = document.getElementById('authModal');
const chatApp = document.getElementById('chatApp');
const usernameInput = document.getElementById('usernameInput');
const joinBtn = document.getElementById('joinBtn');
const authError = document.getElementById('authError');

const currentUsername = document.getElementById('currentUsername');
const userAvatar = document.getElementById('userAvatar');
const onlineCount = document.getElementById('onlineCount');

const messagesContainer = document.getElementById('messagesContainer');
const messageForm = document.getElementById('messageForm');
const messageInput = document.getElementById('messageInput');
const messageSendBtn = messageForm.querySelector('button[type="submit"]');

const roomsList = document.getElementById('roomsList');
const newRoomBtn = document.getElementById('newRoomBtn');
const createRoomModal = document.getElementById('createRoomModal');
const roomNameInput = document.getElementById('roomNameInput');
const roomDescInput = document.getElementById('roomDescInput');
const createRoomBtn = document.getElementById('createRoomBtn');
const closeRoomModalBtn = document.getElementById('closeRoomModalBtn');

const logoutBtn = document.getElementById('logoutBtn');
const menuToggle = document.getElementById('menuToggle');
const sidebar = document.querySelector('.sidebar');
const closeChat = document.getElementById('closeChat');

const currentRoomName = document.getElementById('currentRoom');
const roomDesc = document.getElementById('roomDesc');

const typingIndicator = document.getElementById('typingIndicator');
const typingText = document.getElementById('typingText');

// ===== UTILITY FUNCTIONS =====
function getFirstLetter(str) {
    return str.charAt(0).toUpperCase();
}

function formatTime(date) {
    if (typeof date === 'string') return date;
    return date.toLocaleTimeString('en-US', { 
        hour: '2-digit', 
        minute: '2-digit',
        hour12: true 
    });
}

function scrollToBottom() {
    setTimeout(() => {
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }, 0);
}

function hideSidebar() {
    if (window.innerWidth <= 768) {
        sidebar.classList.remove('open');
        chatApp.classList.remove('sidebar-open');
    }
}

function showSidebar() {
    if (window.innerWidth <= 768) {
        sidebar.classList.add('open');
        chatApp.classList.add('sidebar-open');
    }
}

// ===== AUTHENTICATION FLOW =====
async function joinChat() {
    const username = usernameInput.value.trim();

    if (!username) {
        authError.textContent = 'Please enter a username';
        return;
    }

    if (username.length < 3) {
        authError.textContent = 'Username must be at least 3 characters';
        return;
    }

    authError.textContent = '';
    currentUser = username;
    userAvatar.textContent = getFirstLetter(username);
    currentUsername.textContent = username;

    // Initialize Socket.IO
    initializeSocket();

    // Show chat app
    authModal.classList.remove('active');
    chatApp.classList.remove('hidden');

    // Load rooms
    await loadRooms();

    // Join default room
    socket.emit('join', { username, roomId: 1 });
}

// ===== SOCKET.IO INITIALIZATION =====
function initializeSocket() {
    socket = io(SOCKET_URL);

    // Connection events
    socket.on('connect', () => {
        console.log('Connected to server');
    });

    socket.on('error', (data) => {
        console.error('Socket error:', data.message);
        alert(`Error: ${data.message}`);
    });

    // Message events
    socket.on('load-messages', (messages) => {
        displayMessages(messages);
    });

    socket.on('receive-message', (message) => {
        addMessage(message, false);
    });

    // User events
    socket.on('user-joined', (data) => {
        addSystemMessage(`${data.username} joined the chat`);
        onlineCount.textContent = data.onlineCount;
    });

    socket.on('user-left', (data) => {
        addSystemMessage(`${data.username} left the chat`);
        onlineCount.textContent = data.onlineCount;
    });

    socket.on('online-users', (users) => {
        onlineUsers = new Set(users);
        updateOnlineUsersList();
    });

    // Typing events
    socket.on('user-typing', (username) => {
        if (username !== currentUser) {
            typingText.textContent = `${username} is typing...`;
            typingIndicator.classList.remove('hidden');
        }
    });

    socket.on('user-stop-typing', () => {
        typingIndicator.classList.add('hidden');
    });

    // Room events
    socket.on('room-created', (room) => {
        addRoomToList(room);
    });

    // Disconnect
    socket.on('disconnect', () => {
        console.log('Disconnected from server');
    });
}

// ===== MESSAGE FUNCTIONS =====
function displayMessages(messages) {
    messagesContainer.innerHTML = '';
    messages.forEach(msg => {
        addMessage(msg, false, true);
    });
    if (messages.length === 0) {
        messagesContainer.innerHTML = `
            <div class="welcome-message">
                <h3>Welcome to the Chat!</h3>
                <p>Start a conversation with others</p>
            </div>
        `;
    } else {
        scrollToBottom();
    }
}

function addMessage(message, isOwn = false, skipScroll = false) {
    const isOwnMsg = message.username === currentUser;
    
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${isOwnMsg ? 'own' : ''}`;
    messageDiv.innerHTML = `
        <div class="message-content">
            <div class="message-header">
                <span class="message-username">${message.username}</span>
                <span class="message-time">${formatTime(message.timestamp)}</span>
            </div>
            <p>${escapeHtml(message.content)}</p>
        </div>
    `;

    messagesContainer.innerHTML = messagesContainer.innerHTML.replace(
        '<div class="welcome-message">',
        ''
    );
    if (messagesContainer.innerHTML.includes('Welcome to the Chat')) {
        messagesContainer.innerHTML = '';
    }

    messagesContainer.appendChild(messageDiv);

    if (!skipScroll) {
        scrollToBottom();
    }
}

function addSystemMessage(text) {
    const systemMsg = document.createElement('div');
    systemMsg.className = 'system-message';
    systemMsg.textContent = text;
    messagesContainer.appendChild(systemMsg);
    scrollToBottom();
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// ===== ROOM FUNCTIONS =====
async function loadRooms() {
    try {
        const response = await fetch('/api/rooms');
        const rooms = await response.json();
        roomsList.innerHTML = '';
        rooms.forEach(room => {
            addRoomToList(room);
        });
    } catch (err) {
        console.error('Error loading rooms:', err);
    }
}

function addRoomToList(room) {
    // Check if room already exists
    if (document.querySelector(`[data-room-id="${room.id}"]`)) {
        return;
    }

    const roomItem = document.createElement('div');
    roomItem.className = `room-item ${room.id === 1 ? 'active' : ''}`;
    roomItem.dataset.roomId = room.id;
    roomItem.innerHTML = `
        <div class="room-name"># ${room.name}</div>
        ${room.description ? `<div class="room-badge">${room.description}</div>` : ''}
    `;

    roomItem.addEventListener('click', () => switchRoom(room.id, room.name, room.description));
    roomsList.appendChild(roomItem);
}

function switchRoom(roomId, roomName, roomDescription) {
    currentRoom = roomId;
    currentRoomName.textContent = roomName;
    roomDesc.textContent = roomDescription || '';

    // Update active room highlight
    document.querySelectorAll('.room-item').forEach(item => {
        item.classList.remove('active');
    });
    document.querySelector(`[data-room-id="${roomId}"]`).classList.add('active');

    // Clear messages and typing indicator
    messagesContainer.innerHTML = '<div class="welcome-message"><h3>Loading...</h3></div>';
    typingIndicator.classList.add('hidden');

    // Emit switch room
    socket.emit('switch-room', { roomId });

    hideSidebar();
}

function updateOnlineUsersList() {
    // This can be used to display online users list if needed
    console.log('Online users:', Array.from(onlineUsers));
}

// ===== EVENT LISTENERS =====
// Authentication
joinBtn.addEventListener('click', joinChat);
usernameInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        joinChat();
    }
});

// Message sending
messageForm.addEventListener('submit', (e) => {
    e.preventDefault();
    
    const content = messageInput.value.trim();
    if (!content) return;

    socket.emit('send-message', { content });
    messageInput.value = '';
    messageSendBtn.disabled = false;
    typingIndicator.classList.add('hidden');
});

// Typing indicator
messageInput.addEventListener('input', () => {
    socket.emit('typing');
    
    clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => {
        socket.emit('stop-typing');
    }, 3000);
});

// Room creation
newRoomBtn.addEventListener('click', () => {
    createRoomModal.classList.add('active');
});

createRoomBtn.addEventListener('click', () => {
    const name = roomNameInput.value.trim();
    const description = roomDescInput.value.trim();

    if (!name) {
        alert('Please enter a room name');
        return;
    }

    socket.emit('create-room', { name, description });
    roomNameInput.value = '';
    roomDescInput.value = '';
    createRoomModal.classList.remove('active');
});

closeRoomModalBtn.addEventListener('click', () => {
    createRoomModal.classList.remove('active');
});

// Logout
logoutBtn.addEventListener('click', () => {
    if (socket) socket.disconnect();
    authModal.classList.add('active');
    chatApp.classList.add('hidden');
    currentUser = null;
    usernameInput.value = '';
    authError.textContent = '';
});

// Mobile menu
menuToggle.addEventListener('click', showSidebar);
closeChat.addEventListener('click', hideSidebar);

// Close sidebar when clicking outside on mobile
document.addEventListener('click', (e) => {
    if (window.innerWidth <= 768) {
        if (!sidebar.contains(e.target) && !menuToggle.contains(e.target)) {
            hideSidebar();
        }
    }
});

// Modal close on outside click
createRoomModal.addEventListener('click', (e) => {
    if (e.target === createRoomModal) {
        createRoomModal.classList.remove('active');
    }
});

// Prevent form submission on Enter in room inputs
[roomNameInput, roomDescInput].forEach(input => {
    input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            createRoomBtn.click();
        }
    });
});

// Focus on message input when page loads
usernameInput.focus();

// ===== INITIALIZATION =====
console.log('Chat client loaded');
