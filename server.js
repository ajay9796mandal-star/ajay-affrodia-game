const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });
app.use(express.static(path.join(__dirname, "public")));
app.get("/health", (_, res) => res.json({ ok: true, game: "Our Little Universe", version: "3.0.0" }));

const rooms = new Map();
function roomState(code) {
  if (!rooms.has(code)) rooms.set(code, { players: {}, hearts: [false,false,false,false,false,false], created: Date.now() });
  return rooms.get(code);
}
io.on("connection", socket => {
  socket.on("join-game", ({ name, room }) => {
    const code = (room || Math.random().toString(36).slice(2,8)).toUpperCase().slice(0,8);
    const state = roomState(code);
    if (Object.keys(state.players).length >= 2) {
      socket.emit("join-error", "This room already has two players.");
      return;
    }
    const player = {
      id: socket.id,
      name: String(name || "Player").slice(0,18),
      x: Object.keys(state.players).length ? 3 : -3,
      z: 0, y: 0, rot: 0, action: "idle"
    };
    socket.join(code);
    socket.data.room = code;
    socket.data.player = player;
    state.players[socket.id] = player;
    socket.emit("joined-game", { room: code, self: player, players: Object.values(state.players), hearts: state.hearts });
    socket.to(code).emit("player-joined", player);
    io.to(code).emit("room-count", Object.keys(state.players).length);
  });

  socket.on("move", data => {
    const code = socket.data.room;
    if (!code || !rooms.has(code)) return;
    const p = rooms.get(code).players[socket.id];
    if (!p) return;
    p.x = Math.max(-38, Math.min(38, Number(data.x) || 0));
    p.y = Math.max(0, Math.min(5, Number(data.y) || 0));
    p.z = Math.max(-38, Math.min(38, Number(data.z) || 0));
    p.rot = Number(data.rot) || 0;
    p.action = String(data.action || "idle");
    socket.to(code).emit("player-moved", p);
  });

  socket.on("collect-heart", index => {
    const code = socket.data.room;
    if (!code || !rooms.has(code)) return;
    const state = rooms.get(code);
    if (Number.isInteger(index) && index >= 0 && index < state.hearts.length && !state.hearts[index]) {
      state.hearts[index] = true;
      io.to(code).emit("heart-collected", { index, hearts: state.hearts });
    }
  });

  socket.on("disconnect", () => {
    const code = socket.data.room;
    if (!code || !rooms.has(code)) return;
    const state = rooms.get(code);
    delete state.players[socket.id];
    socket.to(code).emit("player-left", socket.id);
    io.to(code).emit("room-count", Object.keys(state.players).length);
    if (!Object.keys(state.players).length) rooms.delete(code);
  });
});

const port = process.env.PORT || 10000;
server.listen(port, "0.0.0.0", () => console.log("Our Little Universe v3 listening on " + port));
