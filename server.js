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
    pingTimeout: 30000,
    pingInterval: 12000
});

const GRACE_PERIOD_MS = 90000; // 90 secondes avant suppression définitive
const ENDED_ROOM_TTL_MS = 5 * 60 * 1000; // 5 minutes pour garder le classement après un refresh

const candidatePhotosFolders = [
    path.join(__dirname, 'Public', 'Photos'),
    path.join(__dirname, 'public', 'photos'),
    path.join(__dirname, 'comptesblancangercaca', 'public', 'photos'),
    path.join(__dirname, 'comptes', 'blancmangercaca', 'public', 'photos')
];
const photosFolder = candidatePhotosFolders.find(folder => fs.existsSync(folder)) || candidatePhotosFolders[0];

if (fs.existsSync(photosFolder)) {
    app.use(
  '/photos',
  express.static(path.join(__dirname, 'Public', 'Photos'), {
    maxAge: '7d',
    etag: true,
  })
);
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
    const { type, text } = req.body || {};
    if (!text || typeof text !== 'string' || !type) {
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
    if (room.endTimer) {
        clearTimeout(room.endTimer);
        room.endTimer = null;
    }
    if (room.cleanupTimer) {
        clearTimeout(room.cleanupTimer);
        room.cleanupTimer = null;
    }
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
    const connectedPlayers = room.players.filter(p => p.connected !== false);
    const pool = connectedPlayers.length > 0 ? connectedPlayers : room.players;

    if (room.host && pool.some(p => p.socketId === room.host)) {
        return room.host;
    }
    return pool[0].socketId;
}

function remapPlayerSocket(room, player, newSocketId) {
    const oldSocketId = player.socketId;
    player.socketId = newSocketId;
    player.connected = true;
    player.away = false;

    if (room.host === oldSocketId) room.host = newSocketId;
    if (room.currentJudgeSocketId === oldSocketId) room.currentJudgeSocketId = newSocketId;
    if (room.roundWinnerId === oldSocketId) room.roundWinnerId = newSocketId;
    room.submittedCards.forEach((s) => {
        if (s.playerSocketId === oldSocketId) s.playerSocketId = newSocketId;
    });
}

function buildRanking(room) {
    return [...room.players]
        .map(p => ({
            pseudo: p.pseudo,
            score: Math.max(0, p.score)
        }))
        .sort((a, b) => b.score - a.score);
}

function serializePlayers(room) {
    return room.players.map(pl => ({
        pseudo: pl.pseudo,
        avatar: pl.avatar,
        socketId: pl.socketId,
        playerId: pl.playerId,
        score: pl.score,
        connected: pl.connected !== false,
        away: Boolean(pl.away)
    }));
}

function emitFullSnapshot(targetSocket, roomCode, room) {
    const isHost = room.host === targetSocket.id;
    const players = serializePlayers(room);

    targetSocket.emit('room-rejoined', {
        roomCode,
        isHost,
        phase: room.phase,
        ended: Boolean(room.ended),
        ranking: room.finalRanking || null,
        players
    });

    if (room.ended && room.finalRanking) {
        targetSocket.emit('game-over', { ranking: room.finalRanking });
    } else if (room.phase !== 'lobby') {
        broadcastGameState(roomCode);
    }
}

function notifyPlayerLeftBlocking(socket, pseudo) {
    socket.emit('player-left-blocking', { pseudo: pseudo || 'Un joueur' });
}

io.on('connection', (socket) => {
    console.log('Un utilisateur s\'est connecté :', socket.id);

    socket.on('create-room', ({ pseudo, avatar, playerId } = {}) => {
        if (!pseudo || typeof pseudo !== 'string' || !pseudo.trim()) return;
        const cleanPseudo = pseudo.trim().toLowerCase();

        let roomCode;
        do {
            roomCode = Math.floor(10000 + Math.random() * 90000).toString();
        } while (rooms[roomCode]);

        rooms[roomCode] = {
            host: socket.id,
            phase: 'lobby',
            ended: false,
            endTimer: null,
            cleanupTimer: null,
            finalRanking: null,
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
                away: false,
                disconnectTimer: null
            }]
        };

        socket.data.roomCode = roomCode;
        socket.join(roomCode);
        socket.emit('room-created', { roomCode, players: serializePlayers(rooms[roomCode]) });
    });

    socket.on('join-room', ({ roomCode, pseudo, avatar, playerId } = {}) => {
        const room = rooms[roomCode];
        if (!room) {
            return socket.emit('error-msg', 'Ce salon n\'existe pas.');
        }
        if (!pseudo || typeof pseudo !== 'string' || !pseudo.trim()) return;

        const cleanPseudo = pseudo.trim().toLowerCase();
        const existingPlayer = room.players.find(p => p.cleanPseudo === cleanPseudo);

        if (existingPlayer) {
            if (!existingPlayer.connected || (playerId && existingPlayer.playerId === playerId)) {
                if (existingPlayer.disconnectTimer) clearTimeout(existingPlayer.disconnectTimer);
                remapPlayerSocket(room, existingPlayer, socket.id);
                if (avatar) existingPlayer.avatar = avatar;

                socket.data.roomCode = roomCode;
                socket.join(roomCode);

                const playersPayload = serializePlayers(room);
                socket.emit('room-joined', { roomCode, players: playersPayload, ended: room.ended });
                io.to(roomCode).emit('update-players', playersPayload);
                emitFullSnapshot(socket, roomCode, room);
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
            away: false,
            disconnectTimer: null
        });

        socket.data.roomCode = roomCode;
        socket.join(roomCode);

        const playersPayload = serializePlayers(room);
        socket.emit('room-joined', { roomCode, players: playersPayload, ended: room.ended });
        io.to(roomCode).emit('update-players', playersPayload);
        if (room.ended && room.finalRanking) {
            socket.emit('game-over', { ranking: room.finalRanking });
        } else if (room.phase !== 'lobby') {
            broadcastGameState(roomCode);
        }
    });

    socket.on('rejoin-room', ({ roomCode, playerId, pseudo } = {}) => {
        const room = rooms[roomCode];
        if (!room) {
            socket.emit('room-expired', { roomCode });
            return;
        }

        const cleanPseudo = pseudo ? String(pseudo).trim().toLowerCase() : null;
        const player = room.players.find(
            p => (playerId && p.playerId === playerId) || (cleanPseudo && p.cleanPseudo === cleanPseudo)
        );
        if (!player) {
            socket.emit('room-expired', { roomCode });
            return;
        }

        if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
        remapPlayerSocket(room, player, socket.id);

        socket.data.roomCode = roomCode;
        socket.join(roomCode);

        io.to(roomCode).emit('update-players', serializePlayers(room));
        emitFullSnapshot(socket, roomCode, room);
    });

    socket.on('request-room-state', ({ roomCode, playerId } = {}) => {
        const code = roomCode || socket.data.roomCode;
        const room = rooms[code];
        if (!room) {
            socket.emit('room-expired', { roomCode: code });
            return;
        }

        const player = room.players.find(p => p.socketId === socket.id || (playerId && p.playerId === playerId));
        if (player) {
            if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
            remapPlayerSocket(room, player, socket.id);
        }

        socket.data.roomCode = code;
        socket.join(code);
        emitFullSnapshot(socket, code, room);
    });

    socket.on('player-backgrounded', ({ roomCode, playerId } = {}) => {
        const code = roomCode || socket.data.roomCode;
        const room = rooms[code];
        if (!room) return;

        const player = room.players.find(p => p.socketId === socket.id || (playerId && p.playerId === playerId));
        if (!player) return;

        player.away = true;
        io.to(code).emit('update-players', serializePlayers(room));
    });

    socket.on('leave-room-explicit', ({ roomCode, playerId } = {}) => {
        const code = roomCode || socket.data.roomCode;
        const room = rooms[code];
        if (!room) return;

        const idx = room.players.findIndex(p => p.socketId === socket.id || (playerId && p.playerId === playerId));
        if (idx === -1) return;

        const [removed] = room.players.splice(idx, 1);
        if (removed.disconnectTimer) clearTimeout(removed.disconnectTimer);
        socket.leave(code);

        if (room.players.length === 0) {
            clearRoomMemory(code);
            return;
        }

        if (room.host === removed.socketId) {
            const nextConnected = room.players.find(p => p.connected !== false);
            room.host = (nextConnected || room.players[0]).socketId;
        }
        if (room.currentJudgeSocketId === removed.socketId) {
            room.currentJudgeSocketId = resolveFallbackJudge(room);
        }

        io.to(code).emit('update-players', serializePlayers(room));
        if (!room.ended && room.phase !== 'lobby') {
            broadcastGameState(code);
        }
    });

    socket.on('start-game', ({ roomCode } = {}) => {
        const room = rooms[roomCode];
        if (!room || room.players.length === 0) return;

        if (room.cleanupTimer) {
            clearTimeout(room.cleanupTimer);
            room.cleanupTimer = null;
        }
        room.ended = false;
        room.finalRanking = null;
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

    socket.on('judge-show-black-card', ({ roomCode } = {}) => {
        const room = rooms[roomCode];
        if (!room || room.ended) return;
        const judge = room.players.find(p => p.socketId === room.currentJudgeSocketId);
        if (judge && judge.connected === false) {
            return notifyPlayerLeftBlocking(socket, judge.pseudo);
        }
        room.phase = 'choices';
        broadcastGameState(roomCode);
    });

    socket.on('replace-card', ({ roomCode, cardText } = {}) => {
        const room = rooms[roomCode];
        if (!room || room.ended || room.phase !== 'choices') return;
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

    socket.on('submit-card', ({ roomCode, cardText } = {}) => {
        const room = rooms[roomCode];
        if (!room || room.ended || typeof cardText !== 'string') return;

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

        const activeNonJudgeCount = room.players.filter(
            p => p.socketId !== room.currentJudgeSocketId && p.connected !== false
        ).length;
        const requiredSubmissions = Math.max(1, activeNonJudgeCount);

        if (room.submittedCards.length >= requiredSubmissions) {
            room.phase = 'judging';
        }

        broadcastGameState(roomCode);
    });

    socket.on('judge-reveal-card', ({ roomCode, cardIndex } = {}) => {
        const room = rooms[roomCode];
        if (!room || room.ended || room.submittedCards[cardIndex] === undefined) return;
        const judge = room.players.find(p => p.socketId === room.currentJudgeSocketId);
        if (judge && judge.connected === false) {
            return notifyPlayerLeftBlocking(socket, judge.pseudo);
        }

        room.submittedCards[cardIndex].revealed = true;
        broadcastGameState(roomCode);
    });

    socket.on('judge-vote', ({ roomCode, cardIndex } = {}) => {
        const room = rooms[roomCode];
        if (!room || room.ended) return;
        const judge = room.players.find(p => p.socketId === room.currentJudgeSocketId);
        if (judge && judge.connected === false) {
            return notifyPlayerLeftBlocking(socket, judge.pseudo);
        }

        const winningSubmission = room.submittedCards[cardIndex];
        if (!winningSubmission) return;

        const winningPlayer = room.players.find(p => p.socketId === winningSubmission.playerSocketId);
        if (!winningPlayer) {
            return notifyPlayerLeftBlocking(socket, winningSubmission.playerPseudo);
        }

        winningPlayer.score += 1;
        room.roundWinnerId = winningPlayer.socketId;
        room.phase = 'round-ended';

        io.to(roomCode).emit('round-winner', {
            winningSocketId: room.roundWinnerId,
            winnerName: winningPlayer.pseudo
        });

        broadcastGameState(roomCode);
    });

    socket.on('next-round', ({ roomCode } = {}) => {
        const room = rooms[roomCode];
        if (!room || room.ended) return;
        const judge = room.players.find(p => p.socketId === room.currentJudgeSocketId);
        if (judge && judge.connected === false) {
            return notifyPlayerLeftBlocking(socket, judge.pseudo);
        }

        const oldJudgeSocketId = room.currentJudgeSocketId;
        const winningPlayerId = room.roundWinnerId;

        const winningPlayer = winningPlayerId
            ? room.players.find(p => p.socketId === winningPlayerId)
            : null;

        room.currentJudgeSocketId = winningPlayer ? winningPlayer.socketId : resolveFallbackJudge(room);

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

    socket.on('end-game', ({ roomCode } = {}) => {
        const code = roomCode || socket.data.roomCode;
        const room = rooms[code];
        if (!room || room.ended) return;

        room.ended = true;
        room.phase = 'ended';
        room.finalRanking = buildRanking(room);

        io.to(code).emit('game-ending-countdown');
        broadcastGameState(code);

        if (room.endTimer) clearTimeout(room.endTimer);
        room.endTimer = setTimeout(() => {
            if (!rooms[code]) return;
            const ranking = rooms[code].finalRanking || buildRanking(rooms[code]);
            io.to(code).emit('game-over', { ranking });

            if (rooms[code].cleanupTimer) clearTimeout(rooms[code].cleanupTimer);
            rooms[code].cleanupTimer = setTimeout(() => {
                clearRoomMemory(code);
            }, ENDED_ROOM_TTL_MS);
        }, 3000);
    });

    function broadcastGameState(roomCode) {
        const room = rooms[roomCode];
        if (!room) return;

        const judgePlayer = room.players.find(pl => pl.socketId === room.currentJudgeSocketId);
        const judgeName = judgePlayer ? judgePlayer.pseudo : "Quelqu'un";
        const judgeConnected = judgePlayer ? judgePlayer.connected !== false : false;
        const playersPayload = serializePlayers(room);

        room.players.forEach((p) => {
            if (p.connected === false) return;
            const isJudge = (p.socketId === room.currentJudgeSocketId);

            io.to(p.socketId).emit('update-game-state', {
                roomCode: roomCode,
                phase: room.phase,
                ended: Boolean(room.ended),
                ranking: room.finalRanking || null,
                blackCard: room.currentBlackCard,
                isJudge: isJudge,
                judgeName: judgeName,
                judgeConnected: judgeConnected,
                hand: isJudge ? [] : p.hand,
                hasReplacedThisRound: Boolean(p.hasReplacedThisRound),
                submittedCards: room.submittedCards,
                roundWinnerId: room.roundWinnerId,
                players: playersPayload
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
            leavingPlayer.away = true;
            if (leavingPlayer.disconnectTimer) clearTimeout(leavingPlayer.disconnectTimer);

            io.to(code).emit('update-players', serializePlayers(room));
            if (!room.ended && room.phase !== 'lobby') {
                broadcastGameState(code);
            }

            leavingPlayer.disconnectTimer = setTimeout(() => {
                if (!rooms[code]) return;
                const currentRoom = rooms[code];
                const playerStillGone = currentRoom.players.find(
                    p => p.socketId === leavingPlayer.socketId && !p.connected
                );
                if (!playerStillGone) return;

                playerStillGone.avatar = null;
                currentRoom.players = currentRoom.players.filter(p => p.socketId !== playerStillGone.socketId);

                if (currentRoom.players.length === 0) {
                    clearRoomMemory(code);
                } else {
                    if (currentRoom.host === playerStillGone.socketId) {
                        const nextConnected = currentRoom.players.find(p => p.connected !== false);
                        currentRoom.host = (nextConnected || currentRoom.players[0]).socketId;
                    }
                    io.to(code).emit('update-players', serializePlayers(currentRoom));
                    if (!currentRoom.ended && currentRoom.phase !== 'lobby') {
                        broadcastGameState(code);
                    }
                }
            }, GRACE_PERIOD_MS);
        }
    });
});

process.on('uncaughtException', (err) => {
    console.error('UNCATCHED_EXCEPTION:', err);
});

process.on('unhandledRejection', (reason) => {
    console.error('UNHANDLED_REJECTION:', reason);
});

process.on('SIGINT', () => {
    saveCards();
    process.exit();
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
    console.log(`Serveur prêt sur le port ${PORT}`);
});
