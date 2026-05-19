/* ============================================================
   FocusSync - Server Entry Point (server/index.js)
   Syllabus Topics Covered:
   ─ CO1: Node.js modules (require, module.exports)
   ─ CO2: Express middleware pipeline
   ─ CO2: Express-session (cookie-based auth, NOT JWT)
   ─ CO2: REST API design (GET/POST routes)
   ─ CO4: Socket.io real-time bidirectional events
   ─ CO4: Socket rooms for multi-user session sync
   ─ CO3: Mongoose async read/write via async/await
   ─ NEW: distraction_detected event — auto-fires from server
          when Page Visibility API signals a tab-switch
   ============================================================ */

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const session = require('express-session');
const cookieParser = require('cookie-parser');
const path = require('path');

const connectDB = require('./config/db');
const authRoutes = require('./routes/auth');
const sessionRoutes = require('./routes/sessions');
const Session = require('./models/Session');

// CO3: Connect to MongoDB via Mongoose
connectDB();

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// ─── Middleware Pipeline (CO2) ───────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// CO2: Express-session — stores userId in server-side session
// (syllabus requires sessions, NOT JWT)
app.use(session({
  secret: 'focussync_secret_key_2024',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 24 * 60 * 60 * 1000 } // 1 day
}));

// Serve static files (HTML/CSS/JS frontend)
app.use(express.static(path.join(__dirname, 'public')));

// ─── API Routes (CO2: REST) ──────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api', sessionRoutes);

// ─── Page Routes ────────────────────────────────────────────
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pages', 'login.html')));
app.get('/signup', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pages', 'signup.html')));
app.get('/dashboard', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pages', 'dashboard.html')));
app.get('/room', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pages', 'room.html')));
// CO3/CO5: Feature 6 — Leaderboard page served here
app.get('/leaderboard', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pages', 'leaderboard.html')));

// ─── In-memory Room State ────────────────────────────────────
// Stores per-room data between socket events (no DB round-trip needed)
// Structure: { [roomId]: { userCount, distractionCount, session, endTime, sessionDocId } }
const activeSessions = {};

// ─── Socket.io (CO4: Real-time Events) ──────────────────────
io.on('connection', (socket) => {
  console.log('Socket connected:', socket.id);

  // ── JOIN ROOM ─────────────────────────────────────────────
  socket.on('join_room', async ({ roomId, userName }) => {
    socket.join(roomId);
    socket.roomId = roomId;
    socket.userName = userName || 'Anonymous';

    if (!activeSessions[roomId]) {
      activeSessions[roomId] = {
        userCount: 0,
        distractionCount: 0,
        session: null,
        endTime: null,
        sessionDocId: null
      };
    }

    activeSessions[roomId].userCount += 1;
    io.to(roomId).emit('user_count', activeSessions[roomId].userCount);

    // Sync late joiners to running session
    if (activeSessions[roomId].session && activeSessions[roomId].endTime) {
      const remaining = Math.max(0, Math.floor((activeSessions[roomId].endTime - Date.now()) / 1000));
      socket.emit('session_sync', {
        remaining,
        distractionCount: activeSessions[roomId].distractionCount
      });

      // CO5: Feature 5 — Push join event and username to session doc
      if (activeSessions[roomId].sessionDocId) {
        try {
          await Session.findByIdAndUpdate(activeSessions[roomId].sessionDocId, {
            $addToSet: { usernames: socket.userName },
            $push: {
              events: { type: 'join', username: socket.userName, timestamp: new Date() }
            }
          });
        } catch (e) { console.error('Join event update error:', e); }
      }
    }

    socket.emit('distraction_count', activeSessions[roomId].distractionCount);
    console.log(`${socket.userName} joined room: ${roomId}`);
  });


  // ── START SESSION ─────────────────────────────────────────
  socket.on('start_session', async ({ roomId, duration, userId, userName }) => {
    try {
      const durationMs = duration * 60 * 1000;
      const startTime = new Date();
      const endTime = new Date(startTime.getTime() + durationMs);

      activeSessions[roomId] = {
        userCount: activeSessions[roomId]?.userCount || 1,
        distractionCount: 0,
        endTime: endTime.getTime(),
        session: true,
        sessionDocId: null
      };

      // Fetch all users currently in the room
      const sockets = await io.in(roomId).fetchSockets();
      const roomUsernames = sockets.map(s => s.userName || 'Anonymous');
      const uniqueUsernames = [...new Set(roomUsernames)];
      // Ensure the starter is included
      if (!uniqueUsernames.includes(userName || 'Anonymous')) {
        uniqueUsernames.push(userName || 'Anonymous');
      }

      const initialEvents = uniqueUsernames.map(uname => ({
        type: 'join',
        username: uname,
        timestamp: startTime
      }));

      // CO3: Save new session document to MongoDB
      const sessionDoc = new Session({
        roomId,
        userId: userId || null,
        userName: userName || 'Anonymous',
        startTime,
        duration,
        usernames: uniqueUsernames,
        events: initialEvents
      });
      await sessionDoc.save();
      activeSessions[roomId].sessionDocId = sessionDoc._id.toString();

      io.to(roomId).emit('session_started', {
        startTime: startTime.getTime(),
        endTime: endTime.getTime(),
        duration
      });

      console.log(`Session started in room ${roomId} for ${duration} mins`);
    } catch (err) {
      console.error('Start session error:', err);
      socket.emit('error_msg', 'Failed to start session');
    }
  });


  // ── DISTRACTION EVENT ─────────────────────────────────────
  // CO4: Server-side handler for client-emitted 'distraction' event
  // Triggered by: Page Visibility API (tab-switch) OR keyboard shortcut D
  socket.on('distraction', async ({ roomId, source }) => {
    // source = 'visibility' | 'manual' — tracked for analytics
    if (!activeSessions[roomId]) return;

    activeSessions[roomId].distractionCount += 1;
    const count = activeSessions[roomId].distractionCount;

    // Broadcast new count to all users in room
    io.to(roomId).emit('distraction_count', count);

    // NEW: emit a separate event so frontend can animate the counter
    // CO4: Named socket events as a real-time pub/sub mechanism
    io.to(roomId).emit('distraction_detected', {
      count,
      source: source || 'unknown',
      timestamp: Date.now()          // used by Chart.js timeline on dashboard
    });

    // CO3: Persist increment to MongoDB
    if (activeSessions[roomId].sessionDocId) {
      try {
        await Session.findByIdAndUpdate(activeSessions[roomId].sessionDocId, {
          $inc: { distractions: 1 },
          $push: {
            distractionTimestamps: Date.now(),
            // CO5: Feature 5 — log distraction event with username
            events: {
              type: 'distraction',
              username: socket.userName || 'unknown',
              timestamp: new Date()
            }
          }
        });
      } catch (e) {
        console.error('Distraction update error:', e);
      }
    }
  });


  // ── END SESSION ───────────────────────────────────────────
  socket.on('end_session', async ({ roomId }) => {
    try {
      if (!activeSessions[roomId] || !activeSessions[roomId].session) return;

      const endTime = new Date();
      const distractions = activeSessions[roomId].distractionCount;

      if (activeSessions[roomId].sessionDocId) {
        // CO3: Update session document — let pre-save hook compute focusScore
        const doc = await Session.findById(activeSessions[roomId].sessionDocId);
        if (doc) {
          doc.endTime = endTime;
          doc.distractions = distractions;
          // calculateFocusScore() is an instance method on the model (CO3)
          doc.focusScore = doc.calculateFocusScore();

          // CO5: Feature 5 — populate userScores array at session end
          // Snapshot of each participant's focus score based on room distractions
          var snapshotScore = Math.max(0, 100 - distractions * 10);
          doc.userScores = (doc.usernames || []).map(function (uname) {
            return { username: uname, focusScore: snapshotScore, leaveTime: endTime };
          });

          await doc.save();
        }
      }

      // Derive focusScore for the socket event payload
      // Formula: start from 100, subtract 10 per distraction, floor at 0
      const distractPenalty = distractions * 10;
      const focusScore = Math.max(0, 100 - distractPenalty);

      // Reset room state
      activeSessions[roomId].session = null;
      activeSessions[roomId].endTime = null;
      activeSessions[roomId].distractionCount = 0;
      activeSessions[roomId].sessionDocId = null;

      io.to(roomId).emit('session_ended', { focusScore, distractions });

      // P2-8: Broadcast session_complete globally so dashboard can auto-update
      // CO4: socket.io named event to all connected clients (not just room)
      io.emit('session_complete', { roomId, focusScore, distractions });

    } catch (err) {
      console.error('End session error:', err);
    }
  });


  // ── DISCONNECT ────────────────────────────────────────────
  socket.on('disconnect', () => {
    const roomId = socket.roomId;
    if (roomId && activeSessions[roomId]) {
      activeSessions[roomId].userCount = Math.max(0, activeSessions[roomId].userCount - 1);
      io.to(roomId).emit('user_count', activeSessions[roomId].userCount);

      // CO5: Feature 5 — log leave event in session doc
      if (activeSessions[roomId].sessionDocId) {
        Session.findByIdAndUpdate(activeSessions[roomId].sessionDocId, {
          $push: {
            events: {
              type: 'leave',
              username: socket.userName || 'unknown',
              timestamp: new Date()
            }
          }
        }).catch(function (e) { console.error('Leave event error:', e); });
      }
    }
    console.log('Socket disconnected:', socket.id);
  });
});

// ─── Start Server ─────────────────────────────────────────────
const PORT = 8080;
server.listen(PORT, () => {
  console.log(`FocusSync server running on http://localhost:${PORT}`);
});
