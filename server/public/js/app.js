/* ============================================================
   FocusSync - Shared JavaScript (public/js/app.js)
   Syllabus Topics Covered:
   ─ CO1: JavaScript functions, variables, scope
   ─ CO2: DOM manipulation (getElementById, createElement)
   ─ CO2: Event handling (addEventListener)
   ─ CO2: XMLHttpRequest AJAX (NOT fetch/axios – syllabus req.)
   ─ CO2: Window object methods & properties
   ─ CO5: Page Visibility API (distraction detection)
   ─ CO5: Keyboard Events (Space / E / D shortcuts)
   ─ CO5: Blob API (export session report as .txt file)
   ─ CO2: Browser session auth (cookies via express-session)
   ============================================================ */


// ══════════════════════════════════════════════════════════════
// 1. TOAST NOTIFICATION SYSTEM
//    CO2: DOM manipulation — dynamically create/remove elements
// ══════════════════════════════════════════════════════════════

function showToast(message, type, duration) {
  type     = type     || 'info';
  duration = duration || 3500;

  var container = document.getElementById('toast-container');
  if (!container) return;

  var toast        = document.createElement('div');
  toast.className  = 'toast ' + type;
  toast.textContent = message;
  container.appendChild(toast);

  // Auto-remove after duration
  setTimeout(function () {
    toast.style.transition = 'opacity 0.4s ease';
    toast.style.opacity    = '0';
    setTimeout(function () { toast.remove(); }, 400);
  }, duration);
}


// ══════════════════════════════════════════════════════════════
// 2. AJAX HELPER — XMLHttpRequest
//    CO2: xmlhttp object — open, setRequestHeader, send, onreadystatechange
//    Syllabus explicitly requires XHR, NOT fetch/axios
// ══════════════════════════════════════════════════════════════

function ajaxRequest(method, url, data, callback) {
  var xhr = new XMLHttpRequest();           // CO2: XHR object
  xhr.open(method, url, true);             // open(method, url, async)
  xhr.setRequestHeader('Content-Type', 'application/json');

  // readyState values: 0=UNSENT 1=OPENED 2=HEADERS_RECEIVED 3=LOADING 4=DONE
  xhr.onreadystatechange = function () {
    if (xhr.readyState === XMLHttpRequest.DONE) {  // readyState === 4
      try {
        var response = JSON.parse(xhr.responseText);
        callback(xhr.status, response);
      } catch (e) {
        callback(xhr.status, { message: 'Invalid server response' });
      }
    }
  };

  xhr.send(data ? JSON.stringify(data) : null);
}


// ══════════════════════════════════════════════════════════════
// 3. AUTH HELPERS
//    CO2: Session-based auth via cookies (not JWT)
// ══════════════════════════════════════════════════════════════

function checkAuth(callback) {
  ajaxRequest('GET', '/api/auth/me', null, function (status, data) {
    if (status === 200) {
      callback(true, data.user);
    } else {
      callback(false, null);
    }
  });
}

function logout() {
  ajaxRequest('POST', '/api/auth/logout', {}, function () {
    window.location.href = '/login';      // CO2: Window object navigation
  });
}


// ══════════════════════════════════════════════════════════════
// 4. NAVBAR STATE UPDATE
//    CO2: DOM manipulation based on auth state
// ══════════════════════════════════════════════════════════════

function updateNavbar(user) {
  var guestLinks   = document.getElementById('nav-guest');
  var userLinks    = document.getElementById('nav-user');
  var userNameSpan = document.getElementById('nav-username');

  if (user) {
    if (guestLinks)   guestLinks.classList.add('hidden');
    if (userLinks)    userLinks.classList.remove('hidden');
    if (userNameSpan) userNameSpan.textContent = user.name;
  } else {
    if (guestLinks) guestLinks.classList.remove('hidden');
    if (userLinks)  userLinks.classList.add('hidden');
  }
}


// ══════════════════════════════════════════════════════════════
// 5. PAGE VISIBILITY API — DISTRACTION DETECTION
//    CO5: HTML5 Page Visibility API
//    Fires when the user switches away from the FocusSync tab.
//    The event handler is REGISTERED HERE; actual socket.emit
//    is wired inside room.html so we also expose a hook.
// ══════════════════════════════════════════════════════════════

// Global flag: room.html sets this to true when a session starts
window.focusSyncSessionActive = false;
// Callback hook from room.html to trigger distraction logic
window.onFocusDistraction     = null;

document.addEventListener('visibilitychange', function () {
  // CO5: document.hidden is the Page Visibility API property
  if (document.hidden && window.focusSyncSessionActive) {
    // If room.html registered a handler, call it
    if (typeof window.onFocusDistraction === 'function') {
      window.onFocusDistraction('visibility');
    }
  }
});


// ══════════════════════════════════════════════════════════════
// 6. KEYBOARD SHORTCUTS
//    CO2: KeyboardEvent handling
//    Space → Start/Resume | E → End session | D → Report distraction
//    Room.html wires these to socket events via the hook below.
// ══════════════════════════════════════════════════════════════

// Hook: room.html populates this object with action functions
window.focusSyncShortcuts = {
  onSpace: null,   // Start session
  onEnd:   null,   // End session  (E key)
  onDistract: null // Self-report distraction (D key)
};

document.addEventListener('keydown', function (e) {
  // Ignore shortcuts when user is typing in an input/select/textarea
  var tag = document.activeElement ? document.activeElement.tagName : '';
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

  switch (e.key) {
    case ' ':
    case 'Space':
      e.preventDefault();   // prevent page scroll
      if (typeof window.focusSyncShortcuts.onSpace === 'function') {
        window.focusSyncShortcuts.onSpace();
        showToast('▶ Session started via Space key', 'info', 2000);
      }
      break;

    case 'e':
    case 'E':
      if (typeof window.focusSyncShortcuts.onEnd === 'function') {
        window.focusSyncShortcuts.onEnd();
        showToast('⏹ Ending session via E key', 'info', 2000);
      }
      break;

    case 'd':
    case 'D':
      if (typeof window.focusSyncShortcuts.onDistract === 'function') {
        window.focusSyncShortcuts.onDistract();
        showToast('⚡ Distraction self-reported via D key', 'info', 2000);
      }
      break;
  }
});


// ══════════════════════════════════════════════════════════════
// 7. BLOB API — EXPORT SESSION REPORT
//    CO5: Blob API to create downloadable text files in browser
//    Creates a .txt report from last session data without server.
// ══════════════════════════════════════════════════════════════

/**
 * exportSessionReport(sessionData)
 * sessionData = { roomId, duration, focusScore, distractions, date }
 * Uses Blob API to generate and download a .txt report.
 */
function exportSessionReport(sessionData) {
  // Build report content string
  var lines = [
    '========================================',
    '       FocusSync - Session Report       ',
    '========================================',
    '',
    'Room ID       : ' + (sessionData.roomId      || 'N/A'),
    'Date          : ' + (sessionData.date         || new Date().toLocaleString()),
    'Duration      : ' + (sessionData.duration     || 0) + ' minutes',
    'Distractions  : ' + (sessionData.distractions || 0),
    'Focus Score   : ' + (sessionData.focusScore   || 100) + '%',
    '',
    '--- Performance Assessment ---',
    getFocusGrade(sessionData.focusScore),
    '',
    'Tips for next session:',
    ' - Put phone on silent mode',
    ' - Close unrelated browser tabs',
    ' - Stay hydrated',
    '',
    'Generated by FocusSync at ' + new Date().toISOString(),
    '========================================'
  ];

  var reportText = lines.join('\n');

  // CO5: Blob API — create a binary-like object from a string
  var blob = new Blob([reportText], { type: 'text/plain' });

  // CO5: URL.createObjectURL — creates a temporary download URL
  var url = URL.createObjectURL(blob);

  // CO2: DOM manipulation — create an <a> click to trigger download
  var a       = document.createElement('a');
  a.href      = url;
  a.download  = 'focussync-report-' + Date.now() + '.txt';
  document.body.appendChild(a);
  a.click();                                   // trigger download
  document.body.removeChild(a);

  // Release the object URL to free memory
  URL.revokeObjectURL(url);

  showToast('📄 Report downloaded!', 'success', 3000);
}

// Helper: return a short feedback string based on score
function getFocusGrade(score) {
  if (score >= 90) return 'Excellent focus! Keep it up! 🌟';
  if (score >= 70) return 'Good session. A few distractions but well done! 👍';
  if (score >= 50) return 'Average session. Try to reduce distractions next time. 🙂';
  return 'Needs improvement. Limit distractions for a better score. 💪';
}


// ══════════════════════════════════════════════════════════════
// 8. DOMContentLoaded — INIT
//    CO2: Event-driven initialization
// ══════════════════════════════════════════════════════════════

document.addEventListener('DOMContentLoaded', function () {
  // Check auth and update navbar on every page
  checkAuth(function (isLoggedIn, user) {
    updateNavbar(isLoggedIn ? user : null);
  });

  // Logout button (present on protected pages)
  var logoutBtn = document.getElementById('logout-btn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', function (e) {
      e.preventDefault();
      logout();
    });
  }

  // Highlight active nav link by comparing href to current path
  var currentPath = window.location.pathname;
  document.querySelectorAll('.nav-links a').forEach(function (link) {
    if (link.getAttribute('href') === currentPath) {
      link.classList.add('active');
    }
  });

  // Show keyboard shortcuts hint on room page
  if (currentPath === '/room') {
    setTimeout(function () {
      showToast('⌨️ Shortcuts: Space=Start  E=End  D=Distraction', 'info', 5000);
    }, 1500);
  }
});


// ══════════════════════════════════════════════════════════════
// 9. WEB AUDIO API — AUDIO FEEDBACK (no external files)
//    CO2: Feature 4 — Browser Web Audio API (AudioContext, OscillatorNode)
//    Generates beeps using OscillatorNode + GainNode for:
//      - Session start: ascending two-tone
//      - Distraction: sharp warning buzz
//      - Session end: descending completion chime
// ══════════════════════════════════════════════════════════════

// Lazy-create AudioContext on first call (avoids autoplay policy issues)
var _audioCtx = null;
function getAudioCtx() {
  if (!_audioCtx) {
    _audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  // Resume if browser suspended it (requires user gesture)
  if (_audioCtx.state === 'suspended') {
    _audioCtx.resume();
  }
  return _audioCtx;
}

/**
 * _beep(frequency, duration, type, volume)
 * Internal helper: plays a single oscillator tone.
 * CO2: Web Audio API — OscillatorNode + GainNode graph
 */
function _beep(frequency, duration, type, volume) {
  try {
    var ctx  = getAudioCtx();
    var osc  = ctx.createOscillator();   // CO2: OscillatorNode
    var gain = ctx.createGain();         // CO2: GainNode for amplitude control

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.type            = type || 'sine';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(volume || 0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);

    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + duration);
  } catch (e) {
    console.warn('Web Audio API not supported:', e);
  }
}

/**
 * playBeepStart() — ascending two-tone signal (CO2: Feature 4)
 * Plays when user starts a focus session.
 */
function playBeepStart() {
  _beep(440, 0.15, 'sine', 0.35);             // A4
  setTimeout(function () {
    _beep(880, 0.25, 'sine', 0.3);            // A5 (up a octave)
  }, 160);
}

/**
 * playBeepDistraction() — sharp buzz warning (CO2: Feature 4)
 * Plays when a distraction is detected.
 */
function playBeepDistraction() {
  _beep(220, 0.1, 'sawtooth', 0.4);           // Low harsh buzz
  setTimeout(function () {
    _beep(200, 0.15, 'square', 0.3);           // Follow-up buzz
  }, 120);
}

/**
 * playBeepEnd() — descending chime (CO2: Feature 4)
 * Plays when a focus session ends successfully.
 */
function playBeepEnd() {
  _beep(880, 0.2, 'sine', 0.3);               // A5
  setTimeout(function () { _beep(660, 0.2, 'sine', 0.25); }, 220);  // E5
  setTimeout(function () { _beep(550, 0.35, 'sine', 0.2);  }, 440); // C#5
}
