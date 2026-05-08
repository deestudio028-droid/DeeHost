# 🚀 DEEHOST

Host websites directly from Google Drive.

DEEHOST is a lightweight website hosting platform built using:
- Node.js
- Express.js
- Google OAuth
- Google Drive

It allows users to:
- Login with Google
- Deploy websites from Google Drive
- Host public/private websites
- Stream HTML/CSS/JS directly from Drive
- Access websites publicly without login

---

# ✨ Features

- 🌍 Public Website Hosting
- 🔒 Private Website Support
- 🚀 One Click Deploy
- 📂 Google Drive Storage Backend
- ⚡ Fast File Streaming
- 🧠 Dynamic Deployment Registry
- 🎨 Custom HTML/CSS/JS Hosting

---

# 📸 Screenshots

## Dashboard

![Dashboard](./screenshots/dashboard.png)

## Public Website

![Website](./screenshots/website.png)

---

# 🛠 Tech Stack

- Node.js
- Express.js
- Passport.js
- Google OAuth 2.0
- Google Drive
- Axios
- FS Extra

---

# 📂 Project Structure

```bash
DEEHOST/
│
├── routes/
│   ├── authRoutes.js
│   ├── deployRoutes.js
│   └── siteRoutes.js
│
├── services/
│   └── googleDriveService.js
│
├── public/
│
├── deployments.json
├── server.js
├── package.json
└── README.md
```

---

# ⚙️ Installation

## Clone Repository

```bash
git clone https://github.com/YOUR_USERNAME/deehost.git
```

---

## Install Dependencies

```bash
npm install
```

---

## Create `.env`

```env
CLIENT_ID=YOUR_GOOGLE_CLIENT_ID
CLIENT_SECRET=YOUR_GOOGLE_CLIENT_SECRET
SESSION_SECRET=YOUR_SECRET
GOOGLE_API_KEY=YOUR_GOOGLE_API_KEY
```

---

# ▶️ Run Project

```bash
node server.js
```

Server runs at:

```bash
http://localhost:3000
```

---

# 🌍 Public Hosting Example

```bash
http://localhost:3000/portfolio
```

---

# 🔥 How Deployment Works

1. User logs in with Google
2. DEEHOST reads website files from Google Drive
3. Deployment metadata stored in `deployments.json`
4. Public routes stream files directly from Drive
5. Website becomes publicly accessible

---

# 🧠 Future Plans

- Custom Domains
- ZIP Upload Deployments
- Auto Build System
- Deployment History
- Analytics Dashboard
- CDN Caching
- CLI Tool
- Global Hosting

---

# 👨‍💻 Creator

Built by Deepak Founder Of DeeStudio

---

# 📜 License

MIT License