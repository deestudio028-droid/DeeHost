const express = require("express");
const router = express.Router();
const path = require("path");
const fs = require("fs-extra");
const http = require("http");
const axios = require("axios");
const { google } = require("googleapis");
const dbService = require("../services/dbService");


// ======================================
// LOAD DEPLOYMENT
// ======================================

async function loadDeployment(slug) {
    const project = await dbService.getDeployment(slug);
    if (project) {
        return project;
    }

    if (await fs.pathExists("./deployments.json")) {
        const deployments = await fs.readJson("./deployments.json");
        return deployments[slug] || null;
    }

    return null;
}


// ======================================
// DYNAMIC NODE HTTP REVERSE PROXY
// ======================================

function proxyToHostPort(req, res, targetPort, subPath = "/") {
    const options = {
        hostname: "127.0.0.1",
        port: targetPort,
        path: subPath.startsWith("/") ? subPath : "/" + subPath,
        method: req.method,
        headers: {
            ...req.headers,
            host: `127.0.0.1:${targetPort}`
        }
    };

    const proxyReq = http.request(options, (proxyRes) => {
        res.writeHead(proxyRes.statusCode, proxyRes.headers);
        proxyRes.pipe(res, { end: true });
    });

    proxyReq.on("error", (err) => {
        res.status(502).send(`
            <div style="font-family:sans-serif; padding:40px; text-align:center; background:#0b1728; color:#fff; min-height:100vh;">
                <h2>⚡ Dynamic Node.js Gateway Error (502 Bad Gateway)</h2>
                <p>Could not connect to live Node.js process on port <strong>${targetPort}</strong>.</p>
                <p style="color:#ef4444;">${err.message}</p>
                <p><a href="/" style="color:#67e8f9;">Return to Dashboard</a></p>
            </div>
        `);
    });

    if (req.body && Object.keys(req.body).length > 0 && typeof req.body === "object") {
        const bodyData = JSON.stringify(req.body);
        proxyReq.setHeader("Content-Type", "application/json");
        proxyReq.setHeader("Content-Length", Buffer.byteLength(bodyData));
        proxyReq.write(bodyData);
        proxyReq.end();
    } else {
        req.pipe(proxyReq, { end: true });
    }
}


// ======================================
// DOWNLOAD FILE FROM GOOGLE DRIVE
// ======================================

async function getFileContent(fileId, accessToken = null) {
    if (accessToken) {
        try {
            const oauth2Client = new google.auth.OAuth2();
            oauth2Client.setCredentials({
                access_token: accessToken
            });

            const drive = google.drive({
                version: "v3",
                auth: oauth2Client
            });

            const response = await drive.files.get(
                { fileId, alt: "media" },
                { responseType: "arraybuffer" }
            );

            return Buffer.from(response.data);
        } catch (apiError) {
            console.warn(`[Drive API Warning for file ${fileId}]:`, apiError.message);
        }
    }

    // Fallback to public download
    const url = `https://drive.google.com/uc?export=download&id=${fileId}`;

    const response = await axios.get(url, {
        responseType: "arraybuffer"
    });

    return response.data;
}


// ======================================
// WEBSITE ROUTE
// ======================================

router.all("/:slug", async (req, res) => {
    try {
        const slug = req.params.slug;
        const project = await loadDeployment(slug);

        if (!project) {
            return res.status(404).send("Project not found");
        }

        // Reverse Proxy for Dynamic Node.js projects running on hostPort
        if ((project.projectType === "dynamic_node" || project.source === "docker") && project.hostPort) {
            return proxyToHostPort(req, res, project.hostPort, "/");
        }

        // Serve GitHub deployments directly from local build directory
        if (project.source === "github" && project.localPath) {
            const entryHtmlFile = project.entryHtmlPath || "index.html";
            const indexPath = path.join(project.localPath, entryHtmlFile);
            if (await fs.pathExists(indexPath)) {
                return res.sendFile(path.resolve(indexPath));
            }

            // Fallback to index.html if custom entryHtmlPath is not found directly
            const defaultIndexPath = path.join(project.localPath, "index.html");
            if (await fs.pathExists(defaultIndexPath)) {
                return res.sendFile(path.resolve(defaultIndexPath));
            }
            return res.send(`Entry HTML file (${entryHtmlFile}) not found in GitHub deployment output directory.`);
        }

        // Stream Google Drive deployment
        const token = req.user?.accessToken || project.accessToken;
        const htmlBuffer = await getFileContent(project.entryFileId, token);
        let html = htmlBuffer.toString();

        if (project.cssFileId) {
            html = html.replace(
                "</head>",
                `<link rel="stylesheet" href="/assets/${slug}/style.css"></head>`
            );
        }

        if (project.jsFileId) {
            html = html.replace(
                "</body>",
                `<script src="/assets/${slug}/script.js"></script></body>`
            );
        }

        res.send(html);
    } catch (error) {
        console.log(error);
        res.send("Site Error");
    }
});


// ======================================
// ASSET ROUTE FOR DRIVE DEPLOYMENTS
// ======================================

router.get("/assets/:slug/:fileName", async (req, res) => {
    try {
        const slug = req.params.slug;
        const fileName = req.params.fileName;
        const project = await loadDeployment(slug);

        if (!project) {
            return res.send("Project not found");
        }

        if (project.source === "github" && project.localPath) {
            const targetFile = path.join(project.localPath, fileName);
            if (await fs.pathExists(targetFile)) {
                return res.sendFile(path.resolve(targetFile));
            }
        }

        let fileId = null;
        if (fileName.endsWith(".css")) {
            fileId = project.cssFileId;
            res.setHeader("Content-Type", "text/css");
        }

        if (fileName.endsWith(".js")) {
            fileId = project.jsFileId;
            res.setHeader("Content-Type", "application/javascript");
        }

        if (!fileId) {
            return res.send("Asset not found");
        }

        const token = req.user?.accessToken || project.accessToken;
        const content = await getFileContent(fileId, token);
        res.send(content);
    } catch (error) {
        console.log(error);
        res.send("Asset Error");
    }
});

// Wildcard router & dynamic proxy handler
router.all("/:slug/{*filepath}", async (req, res) => {
    try {
        const slug = req.params.slug;
        const project = await loadDeployment(slug);

        if (!project) {
            return res.status(404).send("File not found");
        }

        const relativePath = req.params.filepath || req.params[0] || "";

        // Reverse Proxy for Dynamic Node.js projects
        if ((project.projectType === "dynamic_node" || project.source === "docker") && project.hostPort) {
            return proxyToHostPort(req, res, project.hostPort, relativePath);
        }

        // Static file serving for GitHub deployments
        if (project.source === "github" && project.localPath) {
            const targetFile = path.join(project.localPath, relativePath);
            if (await fs.pathExists(targetFile)) {
                return res.sendFile(path.resolve(targetFile));
            }
        }

        return res.status(404).send("File not found");
    } catch (err) {
        return res.status(500).send("Asset Error");
    }
});

module.exports = router;