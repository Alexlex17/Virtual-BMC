const socket = io();

// Diaporama de fond (changement toutes les 10 secondes)
document.addEventListener("DOMContentLoaded", () => {
    const slides = document.querySelectorAll(".bg-slide");
    let currentSlide = 0;

    if (slides.length > 0) {
        setInterval(() => {
            slides[currentSlide].classList.remove("active");
            currentSlide = (currentSlide + 1) % slides.length;
            slides[currentSlide].classList.add("active");
        }, 10000);
    }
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

let isJoining = false;

// Ouvrir la modale au clic sur Jouer
[navJouerBtn, mainJouerBtn].forEach(btn => {
    btn.addEventListener('click', () => {
        modalContainer.style.display = 'flex';
    });
});

// Fermer la modale
closeModalBtn.addEventListener('click', () => {
    modalContainer.style.display = 'none';
});

// Gestion Rejoindre / Créer
joinBtn.addEventListener('click', () => {
    if (!isJoining) {
        roomCodeInput.style.display = 'block';
        isJoining = true;
        return;
    }
    submitUserAction('join');
});

createBtn.addEventListener('click', () => {
    submitUserAction('create');
});

async function submitUserAction(actionType) {
    const pseudo = pseudoInput.value.trim();
    if (!pseudo) {
        alert("Entre un pseudo valide !");
        return;
    }

    let avatarFilename = null;
    const file = avatarInput.files[0];

    if (file) {
        const formData = new FormData();
        formData.append('avatar', file);

        try {
            const response = await fetch('/upload-avatar', {
                method: 'POST',
                body: formData
            });
            const data = await response.json();
            avatarFilename = data.filename;
        } catch (err) {
            console.error("Erreur upload avatar", err);
        }
    }

    if (actionType === 'create') {
        socket.emit('create-room', { pseudo, avatar: avatarFilename });
    } else {
        const roomCode = roomCodeInput.value.trim().toUpperCase();
        if (!roomCode) {
            alert("Entre un code de salon !");
            return;
        }
        socket.emit('join-room', { roomCode, pseudo, avatar: avatarFilename });
    }
}

socket.on('room-created', ({ roomCode, players }) => {
    enterLobby(roomCode, players);
});

socket.on('update-players', (players) => {
    updatePlayersList(players);
    if (modalContainer.style.display !== 'none' && roomCodeInput.value.trim()) {
        enterLobby(roomCodeInput.value.trim().toUpperCase(), players);
    }
});

socket.on('error-msg', (msg) => {
    alert(msg);
});

function enterLobby(roomCode, players) {
    modalContainer.style.display = 'none';
    lobbyScreen.style.display = 'flex';
    displayRoomCode.textContent = roomCode;
    updatePlayersList(players);
}

function updatePlayersList(players) {
    playersList.innerHTML = '';
    players.forEach(p => {
        const li = document.createElement('li');
        if (p.avatar) {
            li.innerHTML = `<img src="${p.avatar}" style="width:30px; height:30px; border-radius:50%; object-fit:cover;"> ${p.pseudo}`;
        } else {
            li.innerHTML = `<div style="width:30px; height:30px; border-radius:50%; background:#444; display:inline-block;"></div> ${p.pseudo}`;
        }
        playersList.appendChild(li);
    });
}