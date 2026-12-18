const SESSION_KEY = 'bmc_session';
const RECONNECT_DEBOUNCE_MS = 1200;

let isJoining = false;
let currentPseudo = '';
let currentAvatar = null;
let currentRoomCode = '';
let lastReconnectAt = 0;
let isIntentionalLeave = false;

function readSavedSession() {
    try {
        return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    } catch {
        return null;
    }
}

function getOrCreatePlayerId() {
    const saved = readSavedSession();
    if (saved?.playerId) return saved.playerId;
    const playerId = (crypto.randomUUID && crypto.randomUUID()) || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(SESSION_KEY, JSON.stringify({ ...(saved || {}), playerId }));
    return playerId;
}

function saveSession(roomCode, pseudo, avatar) {
    const playerId = getOrCreatePlayerId();
    localStorage.setItem(SESSION_KEY, JSON.stringify({ playerId, roomCode, pseudo, avatar }));
}

function clearSession() {
    const saved = readSavedSession();
    if (saved?.playerId) {
        localStorage.setItem(SESSION_KEY, JSON.stringify({ playerId: saved.playerId }));
    } else {
        localStorage.removeItem(SESSION_KEY);
    }
    currentRoomCode = '';
}

function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Lecture de l’avatar impossible'));
        reader.readAsDataURL(file);
    });
}

const socket = io({
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    timeout: 20000
});

// Éléments UI
const modalContainer = document.getElementById('modal-container');
const lobbyScreen = document.getElementById('lobby-screen');
const navJouerBtn = document.getElementById('nav-jouer-btn');
const mainJouerBtn = document.getElementById('main-jouer-btn');
const closeModalBtn = document.getElementById('close-modal');

const pseudoInput = document.getElementById('pseudo-input');
const avatarInput = document.getElementById('avatar-input');
const createBtn = document.getElementById('create-btn');
const joinBtn = document.getElementById('join-btn');
const roomCodeInput = document.getElementById('room-code-input');
const displayRoomCode = document.getElementById('display-room-code');
const playersList = document.getElementById('players-list');

// Diaporama de fond (changement toutes les 10 secondes)
document.addEventListener('DOMContentLoaded', () => {
    const slides = document.querySelectorAll('.bg-slide');
    let currentSlide = 0;

    if (slides.length > 0) {
        setInterval(() => {
            if (document.visibilityState !== 'visible') return;
            slides[currentSlide].classList.remove('active');
            currentSlide = (currentSlide + 1) % slides.length;
            slides[currentSlide].classList.add('active');
        }, 10000);
    }

    // Pré-remplissage du pseudo si déjà connu
    const saved = readSavedSession();
    if (saved?.pseudo && pseudoInput) {
        pseudoInput.value = saved.pseudo;
    }

    // Tente une resynchro si l'onglet est déjà actif avec une session enregistrée
    if (saved?.roomCode && saved?.pseudo && saved?.playerId) {
        requestSyncIfNeeded(true);
    }
});

// Ouvrir la modale au clic sur Jouer
[navJouerBtn, mainJouerBtn].filter(Boolean).forEach((btn) => {
    btn.addEventListener('click', () => {
        if (modalContainer) modalContainer.style.display = 'flex';
    });
});

// Fermer la modale
if (closeModalBtn && modalContainer) {
    closeModalBtn.addEventListener('click', () => {
        modalContainer.style.display = 'none';
    });
}

// Gestion Rejoindre / Créer
if (joinBtn) {
    joinBtn.addEventListener('click', () => {
        if (!isJoining) {
            if (roomCodeInput) roomCodeInput.style.display = 'block';
            isJoining = true;
            return;
        }
        submitUserAction('join');
    });
}

if (createBtn) {
    createBtn.addEventListener('click', () => {
        submitUserAction('create');
    });
}

async function submitUserAction(actionType) {
    const pseudo = pseudoInput?.value.trim() || '';
    if (!pseudo) {
        alert('Entre un pseudo valide !');
        return;
    }

    const playerId = getOrCreatePlayerId();
    let avatarData = readSavedSession()?.avatar || null;

    if (avatarInput?.files?.[0]) {
        avatarData = await readFileAsDataUrl(avatarInput.files[0]);
    }

    currentPseudo = pseudo;
    currentAvatar = avatarData;
    isIntentionalLeave = false;

    if (actionType === 'create') {
        socket.emit('createRoom', { pseudo, avatar: avatarData, playerId });
        return;
    }

    const roomCode = (roomCodeInput?.value || '').trim().toUpperCase();
    if (!roomCode) {
        alert('Entre un code de salon !');
        return;
    }

    socket.emit('joinRoom', { roomCode, pseudo, avatar: avatarData, playerId });
}

function renderPlayers(players = []) {
    if (!playersList) return;
    playersList.innerHTML = '';
    players.forEach((player) => {
        const item = document.createElement('li');
        const pseudoText = player.pseudo || player.name || 'Joueur';
        const isAway = player.connected === false || player.away === true || player.status === 'away';
        item.textContent = isAway ? `${pseudoText} (en pause)` : pseudoText;
        if (isAway) {
            item.classList.add('player-away');
        }
        playersList.appendChild(item);
    });
}

function enterLobby(roomCode, players = []) {
    currentRoomCode = roomCode;
    isIntentionalLeave = false;
    saveSession(roomCode, currentPseudo || readSavedSession()?.pseudo || '', currentAvatar ?? readSavedSession()?.avatar ?? null);
    if (displayRoomCode) displayRoomCode.textContent = roomCode;
    if (modalContainer) modalContainer.style.display = 'none';
    if (lobbyScreen) lobbyScreen.style.display = 'block';
    renderPlayers(players);
}

function emitReconnect(saved) {
    socket.emit('reconnectPlayer', {
        roomCode: saved.roomCode,
        pseudo: saved.pseudo,
        avatar: saved.avatar || null,
        playerId: saved.playerId
    });
}

function requestSyncIfNeeded(force = false) {
    if (isIntentionalLeave) return;
    const saved = readSavedSession();
    if (!saved?.roomCode || !saved?.pseudo || !saved?.playerId) return;

    const now = Date.now();
    if (!force && now - lastReconnectAt < RECONNECT_DEBOUNCE_MS) return;
    lastReconnectAt = now;

    if (!socket.connected) {
        socket.connect();
        return;
    }

    emitReconnect(saved);
}

// Reconnexion automatique après coupure réseau / verrouillage écran
socket.on('connect', () => {
    if (isIntentionalLeave) return;
    const saved = readSavedSession();
    if (saved?.roomCode && saved?.pseudo && saved?.playerId) {
        lastReconnectAt = Date.now();
        emitReconnect(saved);
    }
});

// Resynchronisation forcée au retour sur Safari / déverrouillage iOS
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
        requestSyncIfNeeded(true);
    }
});

window.addEventListener('pageshow', () => {
    requestSyncIfNeeded(true);
});

window.addEventListener('online', () => {
    requestSyncIfNeeded(true);
});

// Signal léger de présence quand l'onglet repasse en arrière-plan
window.addEventListener('pagehide', () => {
    const saved = readSavedSession();
    if (!isIntentionalLeave && saved?.roomCode && saved?.playerId && socket.connected) {
        socket.emit('playerBackgrounded', {
            roomCode: saved.roomCode,
            playerId: saved.playerId
        });
    }
});

socket.on('roomCreated', ({ roomCode, players }) => {
    enterLobby(roomCode, players);
});

socket.on('roomJoined', ({ roomCode, players }) => {
    enterLobby(roomCode, players);
});

socket.on('roomState', ({ roomCode, players }) => {
    if (roomCode) currentRoomCode = roomCode;
    renderPlayers(players);
});

socket.on('sessionExpired', () => {
    clearSession();
    if (lobbyScreen) lobbyScreen.style.display = 'none';
});

socket.on('errorMessage', (message) => {
    alert(message || 'Une erreur est survenue.');
});
