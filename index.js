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
const sortSelect = document.getElementById('sortSelect');
const searchInput = document.getElementById('searchInput');
const searchBtn = document.getElementById('searchBtn');
const searchContainer = document.getElementById('searchContainer');
const menuToggle = document.getElementById('menuToggle');
const navMenu = document.getElementById('navMenu');
const accountBtn = document.getElementById('accountBtn');
const contactForm = document.getElementById('contactForm');
const toast = document.getElementById('toast');

// ====== INITIALIZATION ======
function init() {
    renderMenu();
    setupEventListeners();
    loadCartFromStorage();
    loadUserFromStorage();
}

function setupEventListeners() {
    // Filter and sort
    filterButtons.forEach(btn => {
        btn.addEventListener('click', () => handleFilter(btn));
    });
    sortSelect.addEventListener('change', (e) => handleSort(e.target.value));
    
    // Search
    searchBtn.addEventListener('click', () => toggleSearch());
    searchInput.addEventListener('input', handleSearch);
    
    // Cart and modals
    cartBtn.addEventListener('click', openCart);
    accountBtn.addEventListener('click', openLogin);
    
    // Menu toggle
    menuToggle.addEventListener('click', toggleMenu);
    
    // Contact form
    contactForm.addEventListener('submit', handleContactForm);
    
    // Payment tabs
    document.querySelectorAll('.payment-tab').forEach(tab => {
        tab.addEventListener('click', () => switchPaymentMethod(tab.dataset.method));
    });
    
    // Close modals on outside click
    window.addEventListener('click', (e) => {
        if (e.target === cartModal) closeCart();
        if (e.target === loginModal) closeLogin();
        if (e.target === paymentModal) closePayment();
        if (e.target === confirmationModal) closeConfirmation();
    });
}

// ====== MENU RENDERING ======
function renderMenu() {
    menuGrid.innerHTML = '';
    
    if (filteredMenu.length === 0) {
        menuGrid.innerHTML = '<p style="grid-column: 1/-1; text-align: center; color: #999;">No items found</p>';
        return;
    }
    
    filteredMenu.forEach(item => {
        const menuItem = document.createElement('div');
        menuItem.className = 'menu-item';
        
        const discountBadge = item.discount > 0 ? `<span class="item-discount">-${item.discount}%</span>` : '';
        const finalPrice = (item.price * (1 - item.discount / 100)).toFixed(2);
        const originalPrice = item.discount > 0 ? `<s>$${item.price.toFixed(2)}</s>` : '';
        const wishlistClass = wishlist.includes(item.id) ? 'added' : '';
        
        menuItem.innerHTML = `
            <div class="item-image">${item.emoji}</div>
            <div class="item-content">
                <div class="item-header">
                    <div>
                        <div class="item-name">${item.name}</div>
                        <div class="item-category">${item.category}</div>
                    </div>
                    ${discountBadge}
                </div>
                <p class="item-description">${item.description}</p>
                <div class="item-rating">⭐ ${item.rating}</div>
                <div class="item-header" style="margin-bottom: 1rem;">
                    <div class="item-price">${originalPrice} $${finalPrice}</div>
                </div>
                <div class="item-actions">
                    <button class="add-to-cart" onclick="addToCart(${item.id})">Add to Cart</button>
                    <button class="wishlist-btn ${wishlistClass}" onclick="toggleWishlist(${item.id})">♥</button>
                </div>
            </div>
        `;
        menuGrid.appendChild(menuItem);
    });
}

// ====== FILTERING & SORTING ======
function handleFilter(btn) {
    filterButtons.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.filter;
    applyFiltersAndSort();
}

function handleSort(value) {
    currentSort = value;
    applyFiltersAndSort();
}

function applyFiltersAndSort() {
    // Filter
    if (currentFilter === 'all') {
        filteredMenu = [...menuData];
    } else {
        filteredMenu = menuData.filter(item => item.category === currentFilter);
    }
    
    // Sort
    switch (currentSort) {
        case 'price-low':
            filteredMenu.sort((a, b) => (a.price * (1 - a.discount / 100)) - (b.price * (1 - b.discount / 100)));
            break;
        case 'price-high':
            filteredMenu.sort((a, b) => (b.price * (1 - b.discount / 100)) - (a.price * (1 - a.discount / 100)));
            break;
        case 'rating':
            filteredMenu.sort((a, b) => b.rating - a.rating);
            break;
        default:
            filteredMenu.sort((a, b) => a.id - b.id);
    }
    
    renderMenu();
}

// ====== SEARCH ======
function toggleSearch() {
    searchContainer.classList.toggle('active');
    if (searchContainer.classList.contains('active')) {
        searchInput.focus();
    }
}

function handleSearch(e) {
    const query = e.target.value.toLowerCase();
    
    if (query.trim() === '') {
        applyFiltersAndSort();
        return;
    }
    
    if (currentFilter === 'all') {
        filteredMenu = menuData.filter(item => 
            item.name.toLowerCase().includes(query) || 
            item.description.toLowerCase().includes(query)
        );
    } else {
        filteredMenu = menuData.filter(item => 
            item.category === currentFilter && 
            (item.name.toLowerCase().includes(query) || 
            item.description.toLowerCase().includes(query))
        );
    }
    
    applyFiltersAndSort();
}

// ====== CART MANAGEMENT ======
function addToCart(itemId) {
    const item = menuData.find(m => m.id === itemId);
    const existingItem = cart.find(c => c.id === itemId);
    
    if (existingItem) {
        existingItem.quantity++;
    } else {
        cart.push({ ...item, quantity: 1 });
    }
    
    updateCart();
    showToast(`${item.name} added to cart!`, 'success');
}

function removeFromCart(itemId) {
    cart = cart.filter(item => item.id !== itemId);
    updateCart();
}

function updateQuantity(itemId, quantity) {
    quantity = parseInt(quantity);
    if (quantity <= 0) {
        removeFromCart(itemId);
    } else {
        const item = cart.find(c => c.id === itemId);
        if (item) item.quantity = quantity;
        updateCart();
    }
}

function updateCart() {
    saveCartToStorage();
    updateCartCount();
    renderCartItems();
    updateCartSummary();
}

function updateCartCount() {
    const count = cart.reduce((sum, item) => sum + item.quantity, 0);
    cartCount.textContent = count;
}

function renderCartItems() {
    const cartItems = document.getElementById('cartItems');
    
    if (cart.length === 0) {
        cartItems.innerHTML = '<div class="cart-empty">Your cart is empty</div>';
        return;
    }
    
    cartItems.innerHTML = cart.map(item => {
        const finalPrice = (item.price * (1 - item.discount / 100)).toFixed(2);
        return `
            <div class="cart-item">
                <div style="font-size: 1.5rem;">${item.emoji}</div>
                <div class="cart-item-info">
                    <div class="cart-item-name">${item.name}</div>
                    <div class="cart-item-price">$${finalPrice}</div>
                </div>
                <div class="quantity-control">
                    <button class="quantity-btn" onclick="updateQuantity(${item.id}, ${item.quantity - 1})">−</button>
                    <input type="number" class="quantity-input" value="${item.quantity}" min="1" onchange="updateQuantity(${item.id}, this.value)">
                    <button class="quantity-btn" onclick="updateQuantity(${item.id}, ${item.quantity + 1})">+</button>
                </div>
                <button class="remove-btn" onclick="removeFromCart(${item.id})">Remove</button>
            </div>
        `;
    }).join('');
}

function updateCartSummary() {
    const subtotal = cart.reduce((sum, item) => {
        const price = item.price * (1 - item.discount / 100);
        return sum + (price * item.quantity);
    }, 0);
    
    const deliveryFee = 2.99;
    const tax = subtotal * 0.1; // 10% tax
    const total = subtotal + deliveryFee + tax;
    
    document.getElementById('subtotal').textContent = `$${subtotal.toFixed(2)}`;
    document.getElementById('tax').textContent = `$${tax.toFixed(2)}`;
    document.getElementById('total').textContent = `$${total.toFixed(2)}`;
    
    // Update payment modal summary
    document.getElementById('paymentSubtotal').textContent = `$${subtotal.toFixed(2)}`;
    document.getElementById('paymentTax').textContent = `$${tax.toFixed(2)}`;
    document.getElementById('paymentTotal').textContent = `$${total.toFixed(2)}`;
}

function saveCartToStorage() {
    localStorage.setItem('cart', JSON.stringify(cart));
}

function loadCartFromStorage() {
    const saved = localStorage.getItem('cart');
    if (saved) {
        cart = JSON.parse(saved);
        updateCartCount();
    }
}

// ====== WISHLIST ======
function toggleWishlist(itemId) {
    const index = wishlist.indexOf(itemId);
    if (index > -1) {
        wishlist.splice(index, 1);
    } else {
        wishlist.push(itemId);
    }
    
    localStorage.setItem('wishlist', JSON.stringify(wishlist));
    renderMenu();
    showToast('Wishlist updated!', 'success');
}

// ====== MODALS ======
function openCart() {
    if (!currentUser) {
        showToast('Please login first!', 'error');
        openLogin();
        return;
    }
    if (cart.length === 0) {
        showToast('Your cart is empty!', 'error');
        return;
    }
    renderCartItems();
    updateCartSummary();
    cartModal.classList.add('show');
}

function closeCart() {
    cartModal.classList.remove('show');
}

function openLogin() {
    loginModal.classList.add('show');
    document.getElementById('authForm').style.display = currentUser ? 'none' : 'block';
    document.getElementById('userInfo').style.display = currentUser ? 'block' : 'none';
}

function closeLogin() {
    loginModal.classList.remove('show');
}

function openPayment() {
    if (cart.length === 0) {
        showToast('Your cart is empty!', 'error');
        return;
    }
    paymentModal.classList.add('show');
    updateCartSummary();
}

function closePayment() {
    paymentModal.classList.remove('show');
}

function proceedToPayment() {
    if (!currentUser) {
        showToast('Please login first!', 'error');
        closeCart();
        openLogin();
        return;
    }
    closeCart();
    openPayment();
}

// ====== PAYMENT ======
function switchPaymentMethod(method) {
    // Hide all payment methods
    document.querySelectorAll('.payment-method').forEach(m => m.classList.remove('active'));
    document.querySelectorAll('.payment-tab').forEach(t => t.classList.remove('active'));
    
    // Show selected method
    document.getElementById(`${method}Payment`).classList.add('active');
    event.target.classList.add('active');
}

function processPayment() {
    // Validation
    const paymentMethod = document.querySelector('.payment-tab.active').dataset.method;
    
    if (paymentMethod === 'card') {
        const cardNumber = document.getElementById('cardNumber').value;
        const cardName = document.getElementById('cardName').value;
        const cardExpiry = document.getElementById('cardExpiry').value;
        const cardCVV = document.getElementById('cardCVV').value;
        
        if (!cardNumber || cardNumber.length !== 16) {
            showToast('Invalid card number (16 digits required)', 'error');
            return;
        }
        if (!cardName) {
            showToast('Please enter cardholder name', 'error');
            return;
        }
        if (!cardExpiry || !cardExpiry.includes('/')) {
            showToast('Invalid expiry date (MM/YY)', 'error');
            return;
        }
        if (!cardCVV || cardCVV.length !== 3) {
            showToast('Invalid CVV (3 digits)', 'error');
            return;
        }
    } else if (paymentMethod === 'upi') {
        const upiId = document.getElementById('upiId').value;
        if (!upiId || !upiId.includes('@')) {
            showToast('Invalid UPI ID', 'error');
            return;
        }
    } else if (paymentMethod === 'wallet') {
        const pin = document.getElementById('walletPin').value;
        if (!pin || pin.length !== 4) {
            showToast('Invalid PIN (4 digits)', 'error');
            return;
        }
    }
    
    // Validate delivery address
    const deliveryAddress = document.getElementById('deliveryAddress').value;
    const deliveryCity = document.getElementById('deliveryCity').value;
    const deliveryPostal = document.getElementById('deliveryPostal').value;
    
    if (!deliveryAddress || !deliveryCity || !deliveryPostal) {
        showToast('Please fill in delivery address', 'error');
        return;
    }
    
    // Process payment
    simulatePaymentProcessing();
}

function simulatePaymentProcessing() {
    const payBtn = document.querySelector('.pay-btn');
    payBtn.disabled = true;
    payBtn.textContent = 'Processing...';
    
    setTimeout(() => {
        completeOrder();
        payBtn.disabled = false;
        payBtn.textContent = 'Complete Payment';
    }, 2000);
}

function completeOrder() {
    // Generate order ID
    const orderId = 'ORD' + Date.now();
    
    // Calculate totals
    const subtotal = cart.reduce((sum, item) => {
        const price = item.price * (1 - item.discount / 100);
        return sum + (price * item.quantity);
    }, 0);
    const tax = subtotal * 0.1;
    const total = subtotal + 2.99 + tax;
    
    // Get delivery address
    const address = document.getElementById('deliveryAddress').value;
    
    // Show confirmation
    document.getElementById('orderId').textContent = orderId;
    document.getElementById('confirmationTotal').textContent = `$${total.toFixed(2)}`;
    document.getElementById('confirmationAddress').textContent = address;
    
    closePayment();
    confirmationModal.classList.add('show');
    
    // Simulate order status updates
    updateOrderStatus();
    
    // Clear cart
    cart = [];
    updateCart();
    
    showToast('Order placed successfully!', 'success');
}

function updateOrderStatus() {
    let step = 1;
    const statusSteps = document.querySelectorAll('.status-step');
    
    const interval = setInterval(() => {
        if (step < statusSteps.length) {
            statusSteps[step - 1].classList.add('active');
            statusSteps[step].classList.remove('active');
            statusSteps[step].classList.add('active');
            step++;
        } else {
            clearInterval(interval);
        }
    }, 3000);
}

// ====== AUTHENTICATION ======
function handleAuth(e) {
    e.preventDefault();
    
    const name = document.getElementById('authName').value;
    const email = document.getElementById('authEmail').value;
    const password = document.getElementById('authPassword').value;
    
    if (!name || !email || !password) {
        showToast('Please fill all fields', 'error');
        return;
    }
    
    // Simple validation
    if (password.length < 6) {
        showToast('Password must be at least 6 characters', 'error');
        return;
    }
    
    currentUser = { name, email, password };
    saveUserToStorage();
    displayUserInfo();
    showToast(`Welcome ${name}!`, 'success');
}

function displayUserInfo() {
    document.getElementById('authForm').style.display = 'none';
    document.querySelector('.toggle-auth').style.display = 'none';
    
    const userInfo = document.getElementById('userInfo');
    userInfo.style.display = 'block';
    document.getElementById('userDisplay').textContent = `Welcome, ${currentUser.name}!`;
    
    accountBtn.textContent = `👤 ${currentUser.name.split(' ')[0]}`;
}

function logout() {
    currentUser = null;
    localStorage.removeItem('user');
    cart = [];
    localStorage.removeItem('cart');
    updateCartCount();
    
    document.getElementById('authForm').style.display = 'block';
    document.querySelector('.toggle-auth').style.display = 'block';
    document.getElementById('userInfo').style.display = 'none';
    document.getElementById('authName').value = '';
    document.getElementById('authEmail').value = '';
    document.getElementById('authPassword').value = '';
    
    accountBtn.textContent = '👤 Account';
    
    closeLogin();
    showToast('Logged out successfully!', 'success');
}

function toggleAuthMode() {
    const form = document.getElementById('authForm');
    const title = document.getElementById('authTitle');
    
    if (title.textContent === 'Login') {
        title.textContent = 'Sign Up';
        document.querySelector('.toggle-auth p').textContent = 'Already have an account? ';
    } else {
        title.textContent = 'Login';
        document.querySelector('.toggle-auth p').textContent = 'Don\'t have an account? ';
    }
}

function saveUserToStorage() {
    localStorage.setItem('user', JSON.stringify(currentUser));
}

function loadUserFromStorage() {
    const saved = localStorage.getItem('user');
    if (saved) {
        currentUser = JSON.parse(saved);
        
        // Temporarily open and close login modal to update display
        const wasOpen = loginModal.classList.contains('show');
        if (!wasOpen) openLogin();
        displayUserInfo();
        if (!wasOpen) closeLogin();
    }
}

// ====== CONTACT FORM ======
function handleContactForm(e) {
    e.preventDefault();
    showToast('Message sent! We\'ll get back to you soon.', 'success');
    contactForm.reset();
}

// ====== MENU TOGGLE ======
function toggleMenu() {
    navMenu.classList.toggle('show');
    
    // Close menu on link click
    document.querySelectorAll('.nav-link').forEach(link => {
        link.addEventListener('click', () => {
            navMenu.classList.remove('show');
        });
    });
}

// ====== TOAST NOTIFICATIONS ======
function showToast(message, type = 'success') {
    toast.textContent = message;
    toast.className = `toast show ${type}`;
    
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

// ====== CLOSE CONFIRMATION ======
function closeConfirmation() {
    confirmationModal.classList.remove('show');
}

// ====== START APPLICATION ======
document.addEventListener('DOMContentLoaded', init);
