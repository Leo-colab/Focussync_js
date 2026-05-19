# FocusSync — Syllabus Edition

> Real-time collaborative study timer built using **only syllabus-approved technologies**.

---

## 🛠 Tech Stack (All From Syllabus)

| Layer      | Technology                          | Syllabus Unit |
|------------|-------------------------------------|---------------|
| HTML       | HTML5 semantic tags, forms, iframes | Unit 1-3      |
| CSS        | CSS3, Box Model, Flexbox, Bootstrap | Unit 4-6      |
| JavaScript | DOM, Events, AJAX (XMLHttpRequest)  | Unit 2        |
| Backend    | Node.js, Express.js, Routing        | Unit 5        |
| Auth       | Express Sessions, Cookies, bcryptjs | Unit 5        |
| Database   | MongoDB + Mongoose (ODM)            | Unit 6        |
| Real-time  | Socket.io (WebSockets)              | Unit 5        |

> ✅ No React. No JWT. No Axios. No Helmet. No rate-limit. No Joi. Just your syllabus.

---

## 📁 Project Structure

```
focussync-syllabus/
└── server/
    ├── config/
    │   └── db.js              ← MongoDB connection (Mongoose)
    ├── middleware/
    │   └── auth.js            ← Session-based auth middleware
    ├── models/
    │   ├── User.js            ← Mongoose User schema + bcrypt
    │   └── Session.js         ← Mongoose Session schema
    ├── routes/
    │   ├── auth.js            ← POST /signup, /login, /logout, GET /me
    │   └── sessions.js        ← GET /sessions, /rooms
    ├── public/
    │   ├── css/style.css      ← Full CSS3 stylesheet
    │   ├── js/app.js          ← Shared JS (AJAX, DOM, Events)
    │   ├── index.html         ← Home page (Bootstrap grid)
    │   └── pages/
    │       ├── login.html     ← Login + form validation
    │       ├── signup.html    ← Signup + form validation
    │       ├── dashboard.html ← Stats + session history table
    │       └── room.html      ← Timer + Socket.io real-time room
    ├── index.js               ← Main Express + Socket.io server
    └── package.json
```

---

## 🚀 Setup & Run

### Prerequisites
- Node.js (v14+)
- MongoDB running locally OR MongoDB Atlas URI

### Steps

```bash
# 1. Go into server folder
cd server

# 2. Install dependencies
npm install

# 3. Start the server
npm start
```

Open your browser at: **http://localhost:5000**

---

## 🔌 API Endpoints

| Method | URL                  | Description              | Auth Required |
|--------|----------------------|--------------------------|---------------|
| POST   | /api/auth/signup     | Register new user        | No            |
| POST   | /api/auth/login      | Login                    | No            |
| POST   | /api/auth/logout     | Logout                   | No            |
| GET    | /api/auth/me         | Get current user         | Yes           |
| GET    | /api/sessions        | Get your session history | Yes           |
| GET    | /api/rooms           | Get your room list       | Yes           |

---

## ⚡ Socket.io Events

### Client → Server
| Event           | Payload                          | Description              |
|-----------------|----------------------------------|--------------------------|
| `join_room`     | `{ roomId, userName }`           | Join a study room        |
| `start_session` | `{ roomId, duration, userId }`   | Start focus session      |
| `distraction`   | `{ roomId }`                     | Report a distraction     |
| `end_session`   | `{ roomId }`                     | End session for all      |

### Server → Client
| Event              | Payload                    | Description              |
|--------------------|----------------------------|--------------------------|
| `user_count`       | `number`                   | Users in room            |
| `distraction_count`| `number`                   | Total distractions       |
| `session_started`  | `{ startTime, endTime }`   | Session began            |
| `session_sync`     | `{ remaining, distractions}` | Late joiner sync       |
| `session_ended`    | `{ focusScore }`           | Session complete         |

---

## 🧪 Syllabus Concepts Demonstrated

- **HTML5**: Semantic tags, forms, `<iframe>`, `<video>`, form elements
- **CSS3**: Selectors, box model, pseudo-classes (`:hover`, `:focus`), flexbox, grid, responsive design with media queries, CSS variables, transitions, animations, shadows
- **Bootstrap 5**: Grid system (`row`, `col-md-*`), utility classes
- **JavaScript**: Variables, functions, arrays, DOM manipulation, event handling, `XMLHttpRequest` (AJAX), `Date`, `setInterval`, `window.location`, URL parsing (`URLSearchParams`)
- **Node.js**: `http` module, `path`, `fs` concept via static files, `URL` parsing
- **Express.js**: Routing, routers, `req`/`res` objects, GET/POST handlers, cookies, sessions, static file serving
- **MongoDB + Mongoose**: Schema definition, CRUD operations (`save`, `find`, `findByIdAndUpdate`, `distinct`)
- **JSON**: Data format for all API requests/responses

---

## 📝 MongoDB Connection

By default connects to: `mongodb://localhost:27017/focussync`

To use MongoDB Atlas, open `server/config/db.js` and replace the URI:
```js
await mongoose.connect('YOUR_ATLAS_URI_HERE');
```
