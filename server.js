require("dotenv").config();

const express = require("express");
const session = require("express-session");
const passport = require("passport");
const GoogleStrategy = require("passport-google-oauth20").Strategy;

const { google } = require("googleapis");

const siteRoutes = require("./routes/siteRoutes");
const deployRoutes = require("./routes/deployRoutes");

const app = express();


// ==============================
// SESSION
// ==============================

app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: true
}));


// ==============================
// PASSPORT
// ==============================

app.use(passport.initialize());
app.use(passport.session());

passport.serializeUser((user, done) => {
    done(null, user);
});

passport.deserializeUser((user, done) => {
    done(null, user);
});

passport.use(new GoogleStrategy(
    {
        clientID: process.env.CLIENT_ID,
        clientSecret: process.env.CLIENT_SECRET,
        callbackURL: "/auth/google/callback"
    },

    (accessToken, refreshToken, profile, done) => {

        profile.accessToken = accessToken;

        return done(null, profile);
    }
));


// ==============================
// HOME DASHBOARD
// ==============================

app.get("/", async (req, res) => {

    if (!req.user) {

        return res.send(`
            <body style="
                background:black;
                color:white;
                font-family:Arial;
                padding:40px;
            ">

                <h1>🚀 DEEHOST</h1>

                <p>
                    Host websites directly from Google Drive
                </p>

                <br>

                <a 
                    href="/auth/google"
                    style="
                        color:cyan;
                        font-size:20px;
                        text-decoration:none;
                    "
                >
                    Login with Google
                </a>

            </body>
        `);
    }

    try {

        const oauth2Client = new google.auth.OAuth2();

        oauth2Client.setCredentials({
            access_token: req.user.accessToken
        });

        const drive = google.drive({
            version: "v3",
            auth: oauth2Client
        });

        // Find DEEHOST_PROJECTS
        const folderResponse = await drive.files.list({
            q: "name='DEEHOST_PROJECTS' and mimeType='application/vnd.google-apps.folder'",
            fields: "files(id, name)"
        });

        const mainFolder = folderResponse.data.files[0];

        if (!mainFolder) {
            return res.send("DEEHOST_PROJECTS folder not found");
        }

        // Get all project folders
        const projectsResponse = await drive.files.list({
            q: `'${mainFolder.id}' in parents and mimeType='application/vnd.google-apps.folder'`,
            fields: "files(id, name)"
        });

        const projects = projectsResponse.data.files;

        let projectCards = "";

        for (const project of projects) {

            // Find deehost.json
            const configResponse = await drive.files.list({
                q: `'${project.id}' in parents and name='deehost.json'`,
                fields: "files(id, name)"
            });

            const configFile = configResponse.data.files[0];

            let config = {
                name: project.name,
                version: "1.0.0",
                description: "No description"
            };

            // Load config
            if (configFile) {

                const configContent = await drive.files.get({
                    fileId: configFile.id,
                    alt: "media"
                }, {
                    responseType: "text"
                });

                config = JSON.parse(configContent.data);
            }

            projectCards += `
                <div style="
                    border:1px solid #333;
                    padding:20px;
                    margin:10px;
                    border-radius:15px;
                    width:300px;
                    background:#111;
                    color:white;
                    box-shadow:0 0 15px rgba(0,255,255,0.15);
                ">

                    <h2>${config.name}</h2>

                    <p>
                        📦 Version: ${config.version}
                    </p>

                    <p>
                        📝 ${config.description}
                    </p>

                    <p>
                        🌍 Public: ${config.public ? "Yes" : "No"}
                    </p>

                    <br>

                    <a 
                        href="/deploy/${project.id}?slug=${project.name}"
                        style="
                            color:lime;
                            text-decoration:none;
                            font-weight:bold;
                            margin-right:20px;
                        "
                    >
                        🚀 Deploy
                    </a>

                    <a 
                        href="/site/${project.id}"
                        style="
                            color:cyan;
                            text-decoration:none;
                            font-weight:bold;
                        "
                    >
                        🌐 Open
                    </a>

                </div>
            `;
        }

        res.send(`
            <body style="
                background:black;
                color:white;
                font-family:Arial;
                padding:30px;
            ">

                <h1>🚀 DEEHOST Dashboard</h1>

                <h2>
                    Welcome ${req.user.displayName}
                </h2>

                <img 
                    src="${req.user.photos[0].value}"
                    width="80"
                    style="
                        border-radius:50%;
                        border:2px solid cyan;
                    "
                />

                <h2 style="margin-top:40px;">
                    📂 Your Projects
                </h2>

                <div style="
                    display:flex;
                    flex-wrap:wrap;
                ">
                    ${projectCards}
                </div>

            </body>
        `);

    } catch (error) {

        console.log(error);

        res.send("Dashboard Error");
    }
});


// ==============================
// GOOGLE AUTH
// ==============================

app.get("/auth/google",

    passport.authenticate("google", {
        scope: [
            "profile",
            "email",
            "https://www.googleapis.com/auth/drive"
        ]
    })
);

app.get("/auth/google/callback",

    passport.authenticate("google", {
        failureRedirect: "/"
    }),

    (req, res) => {
        res.redirect("/");
    }
);


// ==============================
// LOGOUT
// ==============================

app.get("/logout", (req, res) => {

    req.logout(() => {
        res.redirect("/");
    });
});


// ==============================
// DRIVE FILES
// ==============================

app.get("/drive-files", async (req, res) => {

    try {

        if (!req.user) {
            return res.send("Please login first");
        }

        const oauth2Client = new google.auth.OAuth2();

        oauth2Client.setCredentials({
            access_token: req.user.accessToken
        });

        const drive = google.drive({
            version: "v3",
            auth: oauth2Client
        });

        const response = await drive.files.list({
            pageSize: 20,
            fields: "files(id, name)"
        });

        let html = `
            <body style="
                background:black;
                color:white;
                font-family:Arial;
                padding:30px;
            ">

            <h1>📂 Your Google Drive Files</h1>

            <ul>
        `;

        response.data.files.forEach(file => {
            html += `<li>${file.name}</li>`;
        });

        html += `
            </ul>

            <br>

            <a href="/" style="color:cyan;">
                ⬅ Back
            </a>

            </body>
        `;

        res.send(html);

    } catch (error) {

        console.log(error);

        res.send("Error loading Drive files");
    }
});


// ==============================
// ROUTES
// ==============================

app.use("/", deployRoutes);
app.use("/", siteRoutes);


// ==============================
// SERVER
// ==============================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`🚀 DEEHOST running on port ${PORT}`);
});
