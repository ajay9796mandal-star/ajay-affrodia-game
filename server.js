const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.use(express.static("public"));
app.get("/health", (_, res) => res.json({ ok: true, game: "Our Little Universe" }));

const rooms = new Map();
const randomCode = () => crypto.randomBytes(3).toString("hex").toUpperCase();

io.on("connection", socket => {
  socket.on("joinRoom", ({ code, name }) => {
    code = String(code || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
    name = String(name || "Player").trim().slice(0, 18) || "Player";
    if (!code) {
      do { code = randomCode(); } while (rooms.has(code));
    }
    let room = rooms.get(code);
    if (!room) {
      room = { players: new Map(), createdAt: Date.now() };
      rooms.set(code, room);
    }
    if (room.players.size >= 2 && !room.players.has(socket.id)) {
      socket.emit("joinError", "This room already has two players.");
      return;
    }
    const color = room.players.size === 0 ? "#61d6ff" : "#ff83c5";
    const player = { id: socket.id, name, x: room.players.size === 0 ? -2 : 2, z: 0, color };
    room.players.set(socket.id, player);
    socket.join(code);
    socket.data.room = code;
    socket.emit("joined", { code, you: player, players: [...room.players.values()] });
    socket.to(code).emit("playerJoined", player);
    io.to(code).emit("roomState", [...room.players.values()]);
  });

  socket.on("move", data => {
    const code = socket.data.room;
    const room = rooms.get(code);
    if (!room || !room.players.has(socket.id)) return;
    const p = room.players.get(socket.id);
    p.x = Math.max(-18, Math.min(18, Number(data.x) || 0));
    p.z = Math.max(-18, Math.min(18, Number(data.z) || 0));
    socket.to(code).emit("playerMoved", { id: socket.id, x: p.x, z: p.z });
  });

  socket.on("disconnect", () => {
    const code = socket.data.room;
    const room = rooms.get(code);
    if (!room) return;
    room.players.delete(socket.id);
    io.to(code).emit("playerLeft", socket.id);
    io.to(code).emit("roomState", [...room.players.values()]);
    if (room.players.size === 0) rooms.delete(code);
  });
});

const port = process.env.PORT || 3000;
server.listen(port, "0.0.0.0", () => console.log(`Our Little Universe listening on ${port}`));
