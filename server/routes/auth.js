const express = require('express');
const router = express.Router();
const User = require('../models/User');
const requireAuth = require('../middleware/auth');

// POST /api/auth/signup
router.post('/signup', async (req, res) => {
  try {
    const { name, email, password } = req.body;

    // Basic validation
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'All fields are required' });
    }
    if (name.trim().length < 2) {
      return res.status(400).json({ message: 'Name must be at least 2 characters' });
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({ message: 'Invalid email address' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    // Check if email already exists
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(400).json({ message: 'Email already registered' });
    }

    const user = new User({ name: name.trim(), email: email.toLowerCase(), password });
    await user.save();

    // Store user in session
    req.session.userId = user._id;
    req.session.userName = user.name;

    res.status(201).json({
      message: 'Account created successfully',
      user: { id: user._id, name: user.name, email: user.email }
    });
  } catch (err) {
    console.error('Signup error:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    // Store user in session
    req.session.userId = user._id;
    req.session.userName = user.name;

    res.json({
      message: 'Login successful',
      user: { id: user._id, name: user.name, email: user.email }
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) return res.status(500).json({ message: 'Logout failed' });
    res.clearCookie('connect.sid');
    res.json({ message: 'Logged out successfully' });
  });
});

// GET /api/auth/me  - check current session
router.get('/me', requireAuth, async (req, res) => {
  try {
    const user = await User.findById(req.session.userId).select('-password');
    if (!user) return res.status(404).json({ message: 'User not found' });
    // CO2: Return streak data so navbar can show 🔥 badge
    res.json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        streak: user.streak || 0,
        lastSessionDate: user.lastSessionDate || null
      }
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/auth/update-streak
// CO2: Feature 9 — called when a session ends to update consecutive-day streak
router.post('/update-streak', requireAuth, async (req, res) => {
  try {
    const user = await User.findById(req.session.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    var todayStr = new Date().toISOString().slice(0, 10); // 'YYYY-MM-DD'
    var lastDate = user.lastSessionDate;

    if (lastDate === todayStr) {
      // Already updated today — no change
      return res.json({ streak: user.streak });
    }

    // Check if last session was yesterday (consecutive day)
    var yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    var yesterdayStr = yesterday.toISOString().slice(0, 10);

    if (lastDate === yesterdayStr) {
      user.streak        = (user.streak || 0) + 1;  // extend streak
    } else {
      user.streak        = 1;                        // reset streak
    }
    user.lastSessionDate = todayStr;
    await user.save();

    res.json({ streak: user.streak });
  } catch (err) {
    console.error('Streak update error:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
