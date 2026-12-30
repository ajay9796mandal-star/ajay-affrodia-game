const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });
const PORT = process.env.PORT || 10000;
app.use(express.static(path.join(__dirname, "public")));
app.get("/health", (_, res) => res.json({ ok: true, game: "Our Little Universe: The First Realm" }));

const rooms = new Map();
function code() { return Math.random().toString(36).slice(2, 8).toUpperCase(); }
io.on("connection", socket => {
  socket.on("join", ({ name, room }) => {
    name = String(name || "Explorer").slice(0, 18);
    room = String(room || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
    if (!room) { do { room = code(); } while (rooms.has(room)); }
    let state = rooms.get(room);
    if (!state) { state = { players: new Map(), crystals: new Set(), startedAt: Date.now() }; rooms.set(room, state); }
    if (state.players.size >= 2) { socket.emit("room-error", "This realm already has two explorers."); return; }
    socket.join(room); socket.data.room = room;
    const player = { id: socket.id, name, x: state.players.size ? 4 : -4, z: 5, yaw: 0, color: state.players.size ? "#d5a6ff" : "#6fd9ff" };
    state.players.set(socket.id, player);
    socket.emit("joined", { room, player, players: [...state.players.values()], crystals: [...state.crystals] });
    socket.to(room).emit("player-joined", player);
    io.to(room).emit("roster", [...state.players.values()]);
  });
  socket.on("move", data => {
    const room = socket.data.room, state = rooms.get(room), p = state?.players.get(socket.id);
    if (!p || !data) return;
    p.x = Math.max(-85, Math.min(85, Number(data.x) || 0));
    p.z = Math.max(-85, Math.min(85, Number(data.z) || 0));
    p.yaw = Number(data.yaw) || 0;
    socket.to(room).emit("player-moved", p);
  });
  socket.on("crystal", id => {
    const room = socket.data.room, state = rooms.get(room);
    if (!state || typeof id !== "string") return;
    if (!state.crystals.has(id)) { state.crystals.add(id); io.to(room).emit("crystal-found", id); }
  });
  socket.on("disconnect", () => {
    const room = socket.data.room, state = rooms.get(room);
    if (!state) return;
    state.players.delete(socket.id);
    io.to(room).emit("player-left", socket.id);
    io.to(room).emit("roster", [...state.players.values()]);
    if (!state.players.size) rooms.delete(room);
  });
});
server.listen(PORT, "0.0.0.0", () => console.log(`Our Little Universe listening on ${PORT}`));
