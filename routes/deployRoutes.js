const express = require("express");
const router = express.Router();

const fs = require("fs-extra");

const { getDrive } = require("../services/googleDriveService");


// ======================================
// DEPLOY PROJECT
// ======================================

router.get("/deploy/:folderId", async (req, res) => {

    try {

        if (!req.user) {
            return res.send("Login required");
        }

        const folderId = req.params.folderId;

        const drive = await getDrive(req);

        // Get all files inside folder
        const response = await drive.files.list({
            q: `'${folderId}' in parents`,
            fields: "files(id, name)"
        });

        const files = response.data.files;

        let deployment = {
            folderId,
            public: true
        };

        // Find important files
        files.forEach(file => {

            if (file.name === "index.html") {
                deployment.entryFileId = file.id;
            }

            if (file.name === "style.css") {
                deployment.cssFileId = file.id;
            }

            if (file.name === "script.js") {
                deployment.jsFileId = file.id;
            }

            if (file.name === "deehost.json") {
                deployment.configFileId = file.id;
            }
        });

        // Read existing deployments
        let deployments = {};

        if (await fs.pathExists("./deployments.json")) {
            deployments = await fs.readJson("./deployments.json");
        }

        // Save deployment
        const slug =
            req.query.slug ||
            `project-${Date.now()}`;

        deployment.slug = slug;

        deployments[slug] = deployment;

        await fs.writeJson(
            "./deployments.json",
            deployments,
            { spaces: 2 }
        );

        // Public URL
        const publicUrl =
            `http://localhost:3000/${slug}`;

        res.send(`
            <h1>🚀 Deployment Successful</h1>

            <p>
                Project deployed successfully.
            </p>

            <a href="${publicUrl}">
                Open Hosted Website
            </a>
        `);

    } catch (error) {

        console.log(error);

        res.send("Deployment Error");
    }
});

module.exports = router;