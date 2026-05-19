/* ============================================================
   FocusSync - Session Model (server/models/Session.js)
   Syllabus Topics Covered:
   ─ CO3: Mongoose Schema & Model (ODM for MongoDB)
   ─ CO3: Schema types, required fields, defaults
   ─ CO3: Mongoose virtuals (computed properties)
   ─ CO3: Custom instance methods
   ─ CO3: pre-save middleware hook
   ============================================================ */

const mongoose = require('mongoose');

// ── Schema Definition (CO3: Mongoose Schema) ──────────────────
const sessionSchema = new mongoose.Schema({
  roomId:   { type: String, required: true },
  userId:   { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  userName: { type: String, default: 'Anonymous' },

  startTime: { type: Date, required: true },
  endTime:   { type: Date },                    // set when session ends
  duration:  { type: Number },                  // planned duration in minutes

  // distraction tracking
  distractions: { type: Number, default: 0 },

  // Focus score is stored as a Number (0–100).
  // We ALSO expose it as a virtual below so it can be
  // re-derived from distractions whenever needed.
  focusScore: { type: Number, default: 100 },

  // New: actual time user spent (in seconds) – calculated on end
  actualDurationSecs: { type: Number, default: 0 },

  // New: per-minute distraction timestamps for Chart.js timeline
  distractionTimestamps: { type: [Number], default: [] },

  // ── CO5: Feature 5 — Enhanced Session Schema ────────────────
  // Track all participants who joined this session room
  usernames: { type: [String], default: [] },

  // Timestamped event log: join, leave, distraction events per user
  // CO5: Embedded document array (Mongoose sub-document pattern)
  events: [
    {
      type:      { type: String, enum: ['join', 'leave', 'distraction'] },
      username:  { type: String },
      timestamp: { type: Date, default: Date.now }
    }
  ],

  // Per-user focus score snapshot at session end
  // CO5: Array of objects as nested Mongoose schema
  userScores: [
    {
      username:   { type: String },
      focusScore: { type: Number, default: 100 },
      leaveTime:  { type: Date }
    }
  ]

}, { timestamps: true }); // createdAt & updatedAt auto-managed


// ── Virtual: recomputedFocusScore ────────────────────────────
// CO3: Mongoose virtual – not stored in DB, computed on access
// Formula: 100 - (distractions * 10), minimum 0
sessionSchema.virtual('recomputedFocusScore').get(function () {
  return Math.max(0, 100 - this.distractions * 10);
});


// ── Instance Method: calculateFocusScore ────────────────────
// CO3: Mongoose instance methods
// Returns weighted score considering distractions & session length
sessionSchema.methods.calculateFocusScore = function () {
  var plannedSecs  = (this.duration || 0) * 60;
  var actualSecs   = this.actualDurationSecs || plannedSecs;
  var completionRatio = plannedSecs > 0
    ? Math.min(1, actualSecs / plannedSecs)
    : 1;

  // Base penalty: 10 pts per distraction
  var rawScore = 100 - (this.distractions * 10);

  // Bonus: add up to 10 pts if session was completed fully
  var bonus = Math.round(completionRatio * 10);

  return Math.max(0, Math.min(100, rawScore + bonus));
};


// ── Static Method: getStatsForUser ──────────────────────────
// CO3: Mongoose static methods on model
// Returns aggregate stats across all user sessions
sessionSchema.statics.getStatsForUser = async function (userId) {
  var sessions = await this.find({
    userId,
    endTime: { $exists: true }
  });

  var totalSessions     = sessions.length;
  var totalDistractions = sessions.reduce(function (acc, s) { return acc + (s.distractions || 0); }, 0);
  var totalMins         = sessions.reduce(function (acc, s) { return acc + (s.duration    || 0); }, 0);
  var avgScore          = totalSessions > 0
    ? Math.round(sessions.reduce(function (acc, s) { return acc + (s.focusScore || 100); }, 0) / totalSessions)
    : 0;

  return { totalSessions, totalDistractions, totalMins, avgScore };
};


// ── pre-save Middleware ───────────────────────────────────────
// CO3: Mongoose middleware hooks
// Auto-calculate actualDurationSecs and focusScore before saving
sessionSchema.pre('save', function (next) {
  if (this.endTime && this.startTime) {
    // Calculate how many seconds the session actually lasted
    this.actualDurationSecs = Math.round((this.endTime - this.startTime) / 1000);
  }

  // Recompute stored focusScore using our instance method
  if (this.isModified('distractions') || this.isModified('endTime')) {
    this.focusScore = this.calculateFocusScore();
  }

  next();
});


module.exports = mongoose.model('Session', sessionSchema);
