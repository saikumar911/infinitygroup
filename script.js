
// Import Firebase SDKs
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js";
import { getFirestore, collection, addDoc, query, orderBy, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-firestore.js";

// Firebase Configuration (Public config is safe for Firebase)
const firebaseConfig = {
    apiKey: "AIzaSyBHo33u7XGmpObfBAkjchFF89qoPqO8E9E",
    authDomain: "chat8-7df7c.firebaseapp.com",
    projectId: "chat8-7df7c",
    storageBucket: "chat8-7df7c.firebasestorage.app",
    messagingSenderId: "318778276157",
    appId: "1:318778276157:web:151b8361e789e3e120ed54",
    measurementId: "G-HLHDWVQGVF"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// Application Constants
const AUTHORIZED_USERS = [
    "saikumar", "ganga praneesh", "ruthwik", "shiva sai",
    "abubakkar", "srivardhan", "varshith", "rathan"
];
const MASTER_PASSWORD = "SaRuGaShAbSrRaVa";
const LOCAL_STORAGE_KEY = "chatUser";

// DOM Elements
const loginContainer = document.getElementById('login-container');
const chatContainer = document.getElementById('chat-container');
const loginForm = document.getElementById('login-form');
const usernameSelect = document.getElementById('username-select');
const passwordInput = document.getElementById('password-input');
const loginError = document.getElementById('login-error');
const messagesList = document.getElementById('messages-list');
const messageForm = document.getElementById('message-form');
const messageInput = document.getElementById('message-input');
const imageInput = document.getElementById('image-input');
const uploadBtn = document.getElementById('upload-btn');
const uploadOverlay = document.getElementById('upload-overlay');
const logoutBtn = document.getElementById('logout-btn');
const currentUserDisplay = document.getElementById('current-user-display');

// Populate Username Dropdown
AUTHORIZED_USERS.forEach(user => {
    const option = document.createElement('option');
    option.value = user;
    option.textContent = user.charAt(0).toUpperCase() + user.slice(1);
    usernameSelect.appendChild(option);
});

// State
let currentUser = null;

// Initialization
function init() {
    const storedUser = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (storedUser) {
        currentUser = JSON.parse(storedUser);
        showChat();
    } else {
        showLogin();
    }
}

// UI switching
function showLogin() {
    loginContainer.classList.remove('hidden');
    chatContainer.classList.add('hidden');
}

function showChat() {
    loginContainer.classList.add('hidden');
    chatContainer.classList.remove('hidden');
    currentUserDisplay.textContent = currentUser.charAt(0).toUpperCase() + currentUser.slice(1);

    // Initialize Firestore Listener
    listenForMessages();
}

// Login Handler
loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const selectedUser = usernameSelect.value;
    const password = passwordInput.value;

    if (!selectedUser) {
        alert("Please select a user");
        return;
    }

    if (password === MASTER_PASSWORD) {
        currentUser = selectedUser;
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(currentUser));
        passwordInput.value = '';
        loginError.classList.add('hidden');
        showChat();
    } else {
        loginError.classList.remove('hidden');
        passwordInput.classList.add('border-red-500');
        setTimeout(() => passwordInput.classList.remove('border-red-500'), 2000);
    }
});

// Logout Handler
logoutBtn.addEventListener('click', () => {
    localStorage.removeItem(LOCAL_STORAGE_KEY);
    currentUser = null;
    showLogin();
});

// Create Date Divider Element
function createDateDivider(dateString) {
    const div = document.createElement('div');
    div.className = 'date-divider';
    div.innerHTML = `<span class="date-badge">${dateString}</span>`;
    return div;
}

// Message Render Helper
function createMessageElement(data) {
    const isMe = data.sender === currentUser;
    const div = document.createElement('div');
    div.className = `flex ${isMe ? 'justify-end' : 'justify-start'} animate-slide-in mb-4`;

    const initial = data.sender.charAt(0).toUpperCase();
    const avatarColor = stringToColor(data.sender);

    // Call global window function for modal
    const contentHtml = data.imageUrl
        ? `<div class="rounded-xl overflow-hidden mb-1 bg-gray-900 border border-gray-700">
             <img src="${data.imageUrl}" class="max-w-[250px] max-h-[300px] object-contain cursor-pointer hover:opacity-90 transition-opacity" 
             onclick="window.openImageModal(this.src)">
           </div>`
        : '';

    const textHtml = data.text
        ? `<p class="text-sm leading-relaxed ${isMe ? 'text-white' : 'text-gray-100'}">${escapeHtml(data.text)}</p>`
        : '';

    div.innerHTML = `
        <div class="flex items-end max-w-[85%] ${isMe ? 'flex-row-reverse' : 'flex-row'} gap-2">
            <!-- Avatar -->
            <div class="w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center text-xs font-bold text-white shadow-md relative group select-none" 
                 style="background-color: ${avatarColor};" title="${data.sender}">
                ${initial}
                <div class="absolute -top-8 ${isMe ? 'right-0' : 'left-0'}  bg-black/80 text-white text-[10px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                   ${data.sender}
                </div>
            </div>

            <!-- Bubble -->
            <div class="flex flex-col ${isMe ? 'items-end' : 'items-start'}">
                <div class="message-bubble px-4 py-2 shadow-sm ${isMe
            ? 'bg-gradient-to-br from-purple-600 to-pink-600 rounded-2xl rounded-tr-none text-white'
            : 'bg-white/10 border border-white/5 rounded-2xl rounded-tl-none backdrop-blur-md'
        }">
                    ${contentHtml}
                    ${textHtml}
                </div>
                <!-- Timestamp with improved formatting -->
                <span class="text-[10px] text-gray-500 mt-1 px-1">
                     ${data.createdAt ? formatTimestamp(data.createdAt.toDate()) : 'Sending...'}
                </span>
            </div>
        </div>
    `;
    return div;
}

// Main Listener Function
function listenForMessages() {
    // Limit to latest 100 to maintain performance
    const q = query(collection(db, "messages"), orderBy("createdAt", "desc"));

    onSnapshot(q, (snapshot) => {
        messagesList.innerHTML = '';

        const spacer = document.createElement('div');
        spacer.className = "h-4";
        messagesList.appendChild(spacer);

        // Docs come in desc (newest first), reverse to show chronological
        const docs = [];
        snapshot.forEach((doc) => docs.push(doc.data()));
        docs.reverse();

        let lastDate = null;

        docs.forEach(data => {
            if (!data.createdAt) return; // Skip pending writes without timestamp

            const date = data.createdAt.toDate();
            const dateStr = getDisplayDate(date);

            // Insert Divider if date changes
            if (dateStr !== lastDate) {
                messagesList.appendChild(createDateDivider(dateStr));
                lastDate = dateStr;
            }

            messagesList.appendChild(createMessageElement(data));
        });

        // Scroll to bottom
        messagesList.scrollTop = messagesList.scrollHeight;
    });
}

// Send Message
messageForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = messageInput.value.trim();
    if (!text) return;

    try {
        await addDoc(collection(db, "messages"), {
            text: text,
            sender: currentUser,
            createdAt: serverTimestamp()
        });
        messageInput.value = '';
    } catch (e) {
        console.error("Error", e);
        if (e.code === 'permission-denied') alert("Permission Denied: Check Rules");
    }
});

// Image Upload (Base64)
uploadBtn.addEventListener('click', () => imageInput.click());

imageInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    uploadOverlay.classList.remove('hidden');

    const reader = new FileReader();
    reader.onload = function (event) {
        const img = new Image();
        img.onload = function () {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');

            const MAX_WIDTH = 800;
            const MAX_HEIGHT = 800;
            let width = img.width;
            let height = img.height;

            if (width > height) {
                if (width > MAX_WIDTH) {
                    height *= MAX_WIDTH / width;
                    width = MAX_WIDTH;
                }
            } else {
                if (height > MAX_HEIGHT) {
                    width *= MAX_HEIGHT / height;
                    height = MAX_HEIGHT;
                }
            }

            canvas.width = width;
            canvas.height = height;
            ctx.drawImage(img, 0, 0, width, height);

            const dataUrl = canvas.toDataURL('image/jpeg', 0.6);

            addDoc(collection(db, "messages"), {
                text: "",
                imageUrl: dataUrl,
                sender: currentUser,
                createdAt: serverTimestamp()
            })
                .then(() => {
                    uploadOverlay.classList.add('hidden');
                    imageInput.value = '';
                })
                .catch(e => {
                    console.error(e);
                    uploadOverlay.classList.add('hidden');
                    alert("Upload failed.");
                });
        }
        img.src = event.target.result;
    }
    reader.readAsDataURL(file);
});

// --- Date & Color Utils ---

function stringToColor(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    const c = (hash & 0x00FFFFFF).toString(16).toUpperCase();
    return '#' + "00000".substring(0, 6 - c.length) + c;
}

function formatTimestamp(date) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function getDisplayDate(date) {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);

    if (isSameDay(date, today)) {
        return "Today";
    } else if (isSameDay(date, yesterday)) {
        return "Yesterday";
    } else {
        return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
    }
}

function isSameDay(d1, d2) {
    return d1.getFullYear() === d2.getFullYear() &&
        d1.getMonth() === d2.getMonth() &&
        d1.getDate() === d2.getDate();
}

function escapeHtml(text) {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
    return text.replace(/[&<>"']/g, function (m) { return map[m]; });
}

init();
