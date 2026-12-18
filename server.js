const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const { cardDatabase, addCard, saveCards } = require('./cards');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: true,
        methods: ['GET', 'POST']
    },
    pingTimeout: 60000,
    pingInterval: 25000
});

const GRACE_PERIOD_MS = 90000; // 90 secondes avant suppression définitive

const candidatePhotosFolders = [
    path.join(__dirname, 'Public', 'Photos'),
    path.join(__dirname, 'public', 'photos'),
    path.join(__dirname, 'comptesblancangercaca', 'public', 'photos'),
    path.join(__dirname, 'comptes', 'blancmangercaca', 'public', 'photos')
];
const photosFolder = candidatePhotosFolders.find(folder => fs.existsSync(folder)) || candidatePhotosFolders[0];

if (fs.existsSync(photosFolder)) {
    app.use('/photos', express.static(photosFolder));
}

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }
});

// Gestion de la casse macOS (Public) vs Linux/Render (public)
const htmlFolder = fs.existsSync(path.join(__dirname, 'Public'))
    ? path.join(__dirname, 'Public')
    : path.join(__dirname, 'public');

app.use(express.static(htmlFolder));
app.use(express.json());

// Route de santé pour Render
app.get('/healthz', (req, res) => {
    res.status(200).send('ok');
});

app.get('/', (req, res) => {
    res.sendFile(path.join(htmlFolder, 'index.html'));
});

app.get('/api/photos', (req, res) => {
    if (fs.existsSync(photosFolder)) {
        fs.readdir(photosFolder, (err, files) => {
            if (err) return res.json([]);
            const imageExtensions = ['.jpg', '.jpeg', '.png', '.heif', '.webp'];
            const photos = files.filter(file => imageExtensions.includes(path.extname(file).toLowerCase()));
            res.json(photos);
        });
    } else {
        res.json([]);
    }
});

app.get('/api/cards', (req, res) => {
    res.json(cardDatabase);
});

app.post('/api/add-card', (req, res) => {
    const { type, text } = req.body;
    if (!text || !type) {
        return res.status(400).json({ error: 'Données invalides' });
    }
    const success = addCard(type, text.trim());
    if (success) {
        res.json({ 
            success: true, 
            countBlack: cardDatabase.blackCards.length, 
            countWhite: cardDatabase.whiteCards.length 
        });
    } else {
        res.status(400).json({ error: 'La carte existe déjà ou type invalide' });
    }
});

app.post('/upload-avatar', upload.single('avatar'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'Aucun fichier envoyé' });
    }
    const mimeType = req.file.mimetype || 'image/jpeg';
    const base64Avatar = `data:${mimeType};base64,${req.file.buffer.toString('base64')}`;
    res.json({ avatar: base64Avatar });
});

const rooms = {};

function clearRoomMemory(roomCode) {
    const room = rooms[roomCode];
    if (!room) return;
    room.players.forEach((player) => {
        if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
        player.avatar = null;
        player.hand = [];
        player.savedPlayerHand = [];
    });
    room.submittedCards = [];
    delete rooms[roomCode];
}

function formatCardWithPlayers(cardText, players) {
    if (!cardText || !Array.isArray(players) || players.length === 0) {
        return cardText;
    }

    const shuffled = [...players].sort(() => Math.random() - 0.5);
    const p1 = shuffled[0].pseudo;
    const p2 = shuffled.length > 1 ? shuffled[1].pseudo : shuffled[0].pseudo;

    return cardText
        .replace(/\{JOUEUR1\}/gi, p1)
        .replace(/\{JOUEUR2\}/gi, p2)
        .replace(/\{JOUEUR\}/gi, p1);
}

function getUniqueRandomBlackCard(room) {
    if (!cardDatabase.blackCards || cardDatabase.blackCards.length === 0) {
        return "DEFAULT BLACK CARD : ...";
    }
    let available = cardDatabase.blackCards.filter(c => !room.usedBlackCards.includes(c));
    if (available.length === 0) {
        room.usedBlackCards = [];
        available = [...cardDatabase.blackCards];
    }
    const index = Math.floor(Math.random() * available.length);
    const selectedCard = available[index];
    room.usedBlackCards.push(selectedCard);
    return formatCardWithPlayers(selectedCard, room.players);
}

function getUniqueRandomWhiteCards(room, count) {
    if (!cardDatabase.whiteCards || cardDatabase.whiteCards.length === 0) {
        return Array(count).fill("Carte blanche par défaut");
    }
    const hand = [];
    for (let i = 0; i < count; i++) {
        let available = cardDatabase.whiteCards.filter(c => !room.usedWhiteCards.includes(c));
        if (available.length === 0) {
            room.usedWhiteCards = [];
            available = [...cardDatabase.whiteCards];
        }
        const index = Math.floor(Math.random() * available.length);
        const selectedCard = available[index];
        room.usedWhiteCards.push(selectedCard);
        hand.push(formatCardWithPlayers(selectedCard, room.players));
    }
    return hand;
}

function getSingleUniqueRandomWhiteCard(room) {
    if (!cardDatabase.whiteCards || cardDatabase.whiteCards.length === 0) {
        return "Carte blanche par défaut";
    }
    let available = cardDatabase.whiteCards.filter(c => !room.usedWhiteCards.includes(c));
    if (available.length === 0) {
        room.usedWhiteCards = [];
        available = [...cardDatabase.whiteCards];
    }
    const index = Math.floor(Math.random() * available.length);
    const selectedCard = available[index];
    room.usedWhiteCards.push(selectedCard);
    return formatCardWithPlayers(selectedCard, room.players);
}

function resolveFallbackJudge(room) {
    if (!room || !Array.isArray(room.players) || room.players.length === 0) return null;
    if (room.host && room.players.some(p => p.socketId === room.host)) {
        return room.host;
    }
    return room.players[0].socketId;
}

io.on('connection', (socket) => {
    console.log('Un utilisateur s\'est connecté :', socket.id);

    socket.on('create-room', ({ pseudo, avatar, playerId }) => {
        const cleanPseudo = pseudo.trim().toLowerCase();

        let roomCode;
        do {
            roomCode = Math.floor(10000 + Math.random() * 90000).toString();
        } while (rooms[roomCode]);
        
        rooms[roomCode] = {
            host: socket.id,
            phase: 'lobby', 
            currentJudgeSocketId: null,
            currentBlackCard: '',
            submittedCards: [],
            usedBlackCards: [],
            usedWhiteCards: [],
            roundWinnerId: null,
            players: [{
                socketId: socket.id,
                playerId: playerId || socket.id,
                pseudo: pseudo.trim(),
                cleanPseudo,
                avatar: avatar || null,
                score: 0,
                hand: [],
                savedPlayerHand: [],
                hasReplacedThisRound: false,
                connected: true,
                disconnectTimer: null
            }]
        };
        
        socket.join(roomCode);
        socket.emit('room-created', { roomCode, players: rooms[roomCode].players });
    });

    socket.on('join-room', ({ roomCode, pseudo, avatar, playerId }) => {
        const room = rooms[roomCode];
        if (!room) {
            return socket.emit('error-msg', 'Ce salon n\'existe pas.');
        }

        const cleanPseudo = pseudo.trim().toLowerCase();
        const existingPlayer = room.players.find(p => p.cleanPseudo === cleanPseudo);

        if (existingPlayer) {
            if (!existingPlayer.connected || (playerId && existingPlayer.playerId === playerId)) {
                if (existingPlayer.disconnectTimer) clearTimeout(existingPlayer.disconnectTimer);
                const oldSocketId = existingPlayer.socketId;
                existingPlayer.socketId = socket.id;
                existingPlayer.connected = true;
                if (avatar) existingPlayer.avatar = avatar;

                if (room.host === oldSocketId) room.host = socket.id;
                if (room.currentJudgeSocketId === oldSocketId) room.currentJudgeSocketId = socket.id;
                if (room.roundWinnerId === oldSocketId) room.roundWinnerId = socket.id;
                room.submittedCards.forEach(s => {
                    if (s.playerSocketId === oldSocketId) s.playerSocketId = socket.id;
                });

                socket.join(roomCode);
                socket.emit('room-joined', { roomCode, players: room.players });
                io.to(roomCode).emit('update-players', room.players);
                if (room.phase !== 'lobby') {
                    broadcastGameState(roomCode);
                }
                return;
            }
            return socket.emit('error-msg', 'Ce pseudo est déjà utilisé dans ce salon !');
        }

        room.players.push({
            socketId: socket.id,
            playerId: playerId || socket.id,
            pseudo: pseudo.trim(),
            cleanPseudo,
            avatar: avatar || null,
            score: 0,
            hand: [],
            savedPlayerHand: [],
            hasReplacedThisRound: false,
            connected: true,
            disconnectTimer: null
        });
        socket.join(roomCode);
        socket.emit('room-joined', { roomCode, players: room.players });
        io.to(roomCode).emit('update-players', room.players);
    });

    socket.on('rejoin-room', ({ roomCode, playerId, pseudo }) => {
        const room = rooms[roomCode];
        if (!room) return;

        const cleanPseudo = pseudo ? pseudo.trim().toLowerCase() : null;
        const player = room.players.find(
            p => (playerId && p.playerId === playerId) || (cleanPseudo && p.cleanPseudo === cleanPseudo)
        );
        if (!player) return;

        if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
        const oldSocketId = player.socketId;
        player.socketId = socket.id;
        player.connected = true;

        if (room.host === oldSocketId) room.host = socket.id;
        if (room.currentJudgeSocketId === oldSocketId) room.currentJudgeSocketId = socket.id;
        if (room.roundWinnerId === oldSocketId) room.roundWinnerId = socket.id;
        room.submittedCards.forEach(s => {
            if (s.playerSocketId === oldSocketId) s.playerSocketId = socket.id;
        });

        socket.join(roomCode);
        io.to(roomCode).emit('update-players', room.players);
        if (room.phase !== 'lobby') {
            broadcastGameState(roomCode);
        }
    });

    socket.on('start-game', ({ roomCode }) => {
        const room = rooms[roomCode];
        if (!room || room.players.length === 0) return;

        room.phase = 'reading'; 
        room.currentBlackCard = getUniqueRandomBlackCard(room);
        room.submittedCards = [];
        room.roundWinnerId = null;
        room.currentJudgeSocketId = resolveFallbackJudge(room);

        room.players.forEach((player) => {
            player.hasReplacedThisRound = false;
            if (player.socketId === room.currentJudgeSocketId) {
                player.hand = [];
                player.savedPlayerHand = getUniqueRandomWhiteCards(room, 4);
            } else {
                player.hand = getUniqueRandomWhiteCards(room, 4);
                player.savedPlayerHand = [];
            }
        });

        io.to(roomCode).emit('game-started-broadcast', { roomCode });
        broadcastGameState(roomCode);
    });

    socket.on('judge-show-black-card', ({ roomCode }) => {
        const room = rooms[roomCode];
        if (!room) return;
        room.phase = 'choices';
        broadcastGameState(roomCode);
    });

    socket.on('replace-card', ({ roomCode, cardText }) => {
        const room = rooms[roomCode];
        if (!room || room.phase !== 'choices') return;
        if (socket.id === room.currentJudgeSocketId) return;

        const player = room.players.find(p => p.socketId === socket.id);
        if (!player || player.hasReplacedThisRound) return;

        const alreadySubmitted = room.submittedCards.some(s => s.playerSocketId === socket.id);
        if (alreadySubmitted) return;

        const cardIndex = player.hand.findIndex(c => (typeof c === 'string' ? c : c.text) === cardText);
        if (cardIndex === -1) return;

        player.score -= 1;
        player.hasReplacedThisRound = true;

        player.hand = player.hand.map((c, i) => {
            const txt = typeof c === 'string' ? c : c.text;
            return i === cardIndex ? c : txt;
        });

        const newCardText = getSingleUniqueRandomWhiteCard(room);
        player.hand[cardIndex] = { text: newCardText, isNew: true };

        broadcastGameState(roomCode);
        socket.emit('card-replaced-feedback', { cardIndex });
    });

    socket.on('submit-card', ({ roomCode, cardText }) => {
        const room = rooms[roomCode];
        if (!room) return;

        const player = room.players.find(p => p.socketId === socket.id);
        if (!player) return;

        const alreadySubmitted = room.submittedCards.some(s => s.playerSocketId === socket.id);
        if (alreadySubmitted) return;

        const cardIndex = player.hand.findIndex(c => (typeof c === 'string' ? c : c.text) === cardText);
        if (cardIndex !== -1) {
            player.hand[cardIndex] = null;
        }

        room.submittedCards.push({
            playerSocketId: socket.id,
            playerPseudo: player.pseudo,
            cardText: cardText,
            revealed: false
        });

        const nonJudgeCount = room.players.length - 1;
        if (room.submittedCards.length >= nonJudgeCount) {
            room.phase = 'judging';
        }

        broadcastGameState(roomCode);
    });

    socket.on('judge-reveal-card', ({ roomCode, cardIndex }) => {
        const room = rooms[roomCode];
        if (!room || room.submittedCards[cardIndex] === undefined) return;

        room.submittedCards[cardIndex].revealed = true;
        broadcastGameState(roomCode);
    });

    socket.on('judge-vote', ({ roomCode, cardIndex }) => {
        const room = rooms[roomCode];
        if (!room) return;

        const winningSubmission = room.submittedCards[cardIndex];
        if (!winningSubmission) return;

        const winningPlayer = room.players.find(p => p.socketId === winningSubmission.playerSocketId);
        const winnerName = winningPlayer ? winningPlayer.pseudo : "Inconnu";
        if (winningPlayer) winningPlayer.score += 1;

        room.roundWinnerId = winningPlayer ? winningPlayer.socketId : null;
        room.phase = 'round-ended';

        io.to(roomCode).emit('round-winner', {
            winningSocketId: room.roundWinnerId,
            winnerName: winnerName
        });

        broadcastGameState(roomCode);
    });

    socket.on('next-round', ({ roomCode }) => {
        const room = rooms[roomCode];
        if (!room) return;

        const oldJudgeSocketId = room.currentJudgeSocketId;
        const winningPlayerId = room.roundWinnerId;

        if (winningPlayerId && room.players.some(p => p.socketId === winningPlayerId)) {
            room.currentJudgeSocketId = winningPlayerId;
        } else {
            room.currentJudgeSocketId = resolveFallbackJudge(room);
        }

        room.currentBlackCard = getUniqueRandomBlackCard(room);
        room.submittedCards = [];
        room.roundWinnerId = null;
        room.phase = 'reading';

        room.players.forEach((p) => {
            p.hasReplacedThisRound = false;

            if (p.socketId === room.currentJudgeSocketId) {
                const cleanHand = (p.hand || [])
                    .filter(c => c !== null && c !== undefined)
                    .map(c => typeof c === 'string' ? c : c.text);

                if (cleanHand.length > 0) {
                    p.savedPlayerHand = cleanHand;
                } else if (!p.savedPlayerHand || p.savedPlayerHand.length === 0) {
                    p.savedPlayerHand = getUniqueRandomWhiteCards(room, 4);
                }
                p.hand = [];
            } else {
                let slots = [null, null, null, null];

                if (p.socketId === oldJudgeSocketId) {
                    const saved = Array.isArray(p.savedPlayerHand) ? p.savedPlayerHand : [];
                    for (let i = 0; i < 4; i++) {
                        slots[i] = saved[i] ? (typeof saved[i] === 'string' ? saved[i] : saved[i].text) : null;
                    }
                    p.savedPlayerHand = [];
                } else {
                    const current = Array.isArray(p.hand) ? p.hand : [];
                    for (let i = 0; i < 4; i++) {
                        const item = current[i];
                        slots[i] = item ? (typeof item === 'string' ? item : item.text) : null;
                    }
                }

                for (let i = 0; i < 4; i++) {
                    if (!slots[i]) {
                        slots[i] = { text: getSingleUniqueRandomWhiteCard(room), isNew: true };
                    }
                }

                p.hand = slots;
            }
        });

        broadcastGameState(roomCode);
    });

    socket.on('end-game', ({ roomCode }) => {
        const room = rooms[roomCode];
        if (!room) return;

        io.to(roomCode).emit('game-ending-countdown');

        setTimeout(() => {
            const ranking = [...room.players]
                .map(p => ({
                    pseudo: p.pseudo,
                    score: Math.max(0, p.score)
                }))
                .sort((a, b) => b.score - a.score);
            io.to(roomCode).emit('game-over', { ranking });
            clearRoomMemory(roomCode);
        }, 3000);
    });

    function broadcastGameState(roomCode) {
        const room = rooms[roomCode];
        if (!room) return;

        if (!room.players.some(p => p.socketId === room.currentJudgeSocketId) && room.players.length > 0) {
            room.currentJudgeSocketId = resolveFallbackJudge(room);
        }

        const judgePlayer = room.players.find(pl => pl.socketId === room.currentJudgeSocketId);
        const judgeName = judgePlayer ? judgePlayer.pseudo : "Quelqu'un";

        room.players.forEach((p) => {
            const isJudge = (p.socketId === room.currentJudgeSocketId);

            io.to(p.socketId).emit('update-game-state', {
                roomCode: roomCode,
                phase: room.phase,
                blackCard: room.currentBlackCard,
                isJudge: isJudge,
                judgeName: judgeName,
                hand: isJudge ? [] : p.hand,
                hasReplacedThisRound: Boolean(p.hasReplacedThisRound),
                submittedCards: room.submittedCards,
                roundWinnerId: room.roundWinnerId,
                players: room.players.map(pl => ({
                    pseudo: pl.pseudo,
                    avatar: pl.avatar,
                    socketId: pl.socketId,
                    score: pl.score,
                    connected: pl.connected !== false
                }))
            });
        });
    }

    socket.on('disconnect', () => {
        console.log('Utilisateur déconnecté :', socket.id);
        for (const code in rooms) {
            const room = rooms[code];
            const leavingPlayer = room.players.find(p => p.socketId === socket.id);
            if (!leavingPlayer) continue;

            leavingPlayer.connected = false;
            if (leavingPlayer.disconnectTimer) clearTimeout(leavingPlayer.disconnectTimer);

            leavingPlayer.disconnectTimer = setTimeout(() => {
                if (!rooms[code]) return;
                const currentRoom = rooms[code];
                const playerStillGone = currentRoom.players.find(p => p.socketId === leavingPlayer.socketId && !p.connected);
                if (!playerStillGone) return;

                playerStillGone.avatar = null;
                currentRoom.players = currentRoom.players.filter(p => p.socketId !== playerStillGone.socketId);

                if (currentRoom.players.length === 0) {
                    clearRoomMemory(code);
                } else {
                    if (currentRoom.host === playerStillGone.socketId) {
                        currentRoom.host = currentRoom.players[0].socketId;
                    }
                    if (currentRoom.currentJudgeSocketId === playerStillGone.socketId) {
                        currentRoom.currentJudgeSocketId = resolveFallbackJudge(currentRoom);
                    }
                    io.to(code).emit('update-players', currentRoom.players);
                    broadcastGameState(code);
                }
            }, GRACE_PERIOD_MS);
        }
    });
});

process.on('SIGINT', () => {
    saveCards();
    process.exit();
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
    console.log(`Serveur prêt sur le port ${PORT}`);
});
