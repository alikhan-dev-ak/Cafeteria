// Socket.io real-time layer. Clients authenticate with their JWT; each user joins a private room
// (`user:<id>`) and staff/admin also join the shared `staff` room.
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const config = require('../config/config');
const db = require('../config/db');

let io = null;

function init(server) {
  io = new Server(server);
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth && socket.handshake.auth.token;
      const payload = jwt.verify(token, config.jwtSecret);
      const user = await db.one('SELECT id, role, is_active FROM users WHERE id = ?', [payload.id]);
      if (!user || !user.is_active) throw new Error('inactive');
      socket.user = user;
      next();
    } catch (e) { next(new Error('unauthorized')); }
  });
  io.on('connection', (socket) => {
    socket.join(`user:${socket.user.id}`);
    if (socket.user.role !== 'customer') socket.join('staff');
  });
  return io;
}

const toUser = (id, event, data) => { if (io && id) io.to(`user:${id}`).emit(event, data); };
const toStaff = (event, data) => { if (io) io.to('staff').emit(event, data); };

module.exports = { init, toUser, toStaff };
