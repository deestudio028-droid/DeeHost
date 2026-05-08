---

# 🚀 DEEHOST

> Host websites directly from Google Drive.

DEEHOST is a lightweight cloud hosting platform that allows users to deploy and host static websites directly from their Google Drive.

Built using:

* Node.js
* Express.js
* Google OAuth 2.0
* Google Drive API

Users can:

* Login with Google
* Deploy websites instantly
* Host public or private websites
* Stream HTML/CSS/JS directly from Google Drive
* Share hosted websites publicly without exposing Drive access

---

# ✨ Features

* 🌍 Public Website Hosting
* 🔒 Private Website Support
* 🚀 One Click Deployment
* 📂 Google Drive as Storage Backend
* ⚡ Fast File Streaming
* 🧠 Dynamic Deployment Registry
* 🎨 Static HTML/CSS/JS Hosting
* 🔑 Google OAuth Authentication
* 📦 Deployment Metadata System
* 🌐 Public Shareable URLs

---

# 🛠 Tech Stack

| Technology       | Usage                |
| ---------------- | -------------------- |
| Node.js          | Backend Runtime      |
| Express.js       | Web Server           |
| Passport.js      | Authentication       |
| Google OAuth 2.0 | User Login           |
| Google Drive API | File Hosting Backend |
| Axios            | API Requests         |
| FS Extra         | File Utilities       |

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
├── .env
├── server.js
├── package.json
└── README.md
```

---

# ⚙️ Installation

## 1️⃣ Clone Repository

```bash
git clone https://github.com/deestudio028-droid/DeeHost.git
```

---

## 2️⃣ Enter Project Folder

```bash
cd DeeHost
```

---

## 3️⃣ Install Dependencies

```bash
npm install
```

---

# 🔐 Google Cloud Setup

## Create Google OAuth Credentials

1. Open Google Cloud Console
2. Create a new project
3. Enable:

   * Google Drive API
   * Google OAuth API

---

## Create OAuth Client

Go to:

```text
APIs & Services → Credentials
```

Create:

```text
OAuth Client ID
```

Application Type:

```text
Web Application
```

---

## Add Authorized Origins

### Development

```text
http://localhost:3000
```

### Production

```text
https://yourdomain.com
```

---

## Add Redirect URIs

### Development

```text
http://localhost:3000/auth/google/callback
```

### Production

```text
https://yourdomain.com/auth/google/callback
```

---

# 🔑 Environment Variables

Create `.env`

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

```text
http://localhost:3000
```

---

# 📂 User Setup

Each user should create a folder inside their Google Drive:

```text
DEEHOST_PROJECTS
```

Inside that folder:

```text
Portfolio/
├── index.html
├── style.css
└── script.js
```

---

# 🚀 Deployment Flow

1. User logs in with Google
2. DEEHOST accesses their Drive
3. Website files are detected
4. Deployment metadata stored in:

```text
deployments.json
```

5. Website becomes publicly accessible

---

# 🌍 Public Hosting Example

```text
http://localhost:3000/portfolio
```

Production:

```text
https://yourdomain.com/portfolio
```

---

# 🧠 How It Works

DEEHOST does NOT directly expose Google Drive files publicly.

Instead:

* Files stay inside Google Drive
* DEEHOST streams files securely
* Public visitors access websites through the DEEHOST server
* Deployment metadata maps routes to Drive file IDs

This creates a lightweight hosting layer powered entirely by Google Drive.

---

# 🔥 Future Plans

* 🌐 Custom Domains
* 📦 ZIP Upload Deployments
* ⚡ Auto Build System
* 🧠 AI Deployment Assistant
* 📊 Analytics Dashboard
* 🚀 CDN Caching
* 🖥 CLI Tool
* 🌍 Global Edge Hosting
* 🔄 Live Reload Deployments
* 📱 Mobile Dashboard

---

# 👨‍💻 Creator

Built with ❤️ by Deepak
Founder of DeeStudio

---

# 📜 License

MIT License

---

# ⭐ Support

If you like this project:

* Star the repository ⭐
* Share the project 🚀
* Contribute ideas 💡

---

# 🌐 Repository

```text
https://github.com/deestudio028-droid/DeeHost
```
