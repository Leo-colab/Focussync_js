const express = require('express');
const router = express.Router();
const Session = require('../models/Session');
const requireAuth = require('../middleware/auth');

// GET /api/sessions - get all completed sessions for logged in user
router.get('/sessions', requireAuth, async (req, res) => {
  try {
    const sessions = await Session.find({ userId: req.session.userId, endTime: { $exists: true } })
      .sort({ createdAt: -1 })
      .limit(20);
    res.json({ sessions });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/rooms - get list of active or recent room IDs
router.get('/rooms', requireAuth, async (req, res) => {
  try {
    const rooms = await Session.distinct('roomId', { userId: req.session.userId });
    res.json({ rooms });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/stats - aggregate stats for the logged-in user
// CO3: Calls Session.getStatsForUser() static method (Mongoose static)
router.get('/stats', requireAuth, async (req, res) => {
  try {
    const stats = await Session.getStatsForUser(req.session.userId);
    res.json({ stats });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/leaderboard
// CO3/CO5: Feature 6 — MongoDB aggregation to rank users by avg focus score
// Returns top 10 users with: username, totalSessions, avgFocusScore, rank
router.get('/leaderboard', requireAuth, async (req, res) => {
  try {
    // CO5: Mongoose aggregation pipeline
    var results = await Session.aggregate([
      {
        // Stage 1: Only include sessions that have ended (completed)
        $match: { endTime: { $exists: true }, userName: { $exists: true, $ne: '' } }
      },
      {
        // Stage 2: Group by userName, count sessions and average score
        $group: {
          _id:           '$userName',
          totalSessions: { $sum: 1 },
          avgFocusScore: { $avg: '$focusScore' },
          totalMins:     { $sum: '$duration' }
        }
      },
      {
        // Stage 3: Sort descending by avg score
        $sort: { avgFocusScore: -1 }
      },
      {
        // Stage 4: Return only top 10
        $limit: 10
      },
      {
        // Stage 5: Rename _id to username and round the score
        $project: {
          _id:           0,
          username:      '$_id',
          totalSessions: 1,
          avgFocusScore: { $round: ['$avgFocusScore', 1] },
          totalMins:     1
        }
      }
    ]);

    // Add rank numbers (JS logic on the result array — CO2)
    var ranked = results.map(function (entry, index) {
      entry.rank = index + 1;
      return entry;
    });

    res.json({ leaderboard: ranked });
  } catch (err) {
    console.error('Leaderboard error:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
