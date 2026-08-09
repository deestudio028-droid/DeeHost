const express = require("express");
const router = express.Router();
const githubService = require("../services/githubService");

router.post("/api/github/deploy", async (req, res) => {
    try {
        const { repoUrl, branch, customBuildCommand, customOutputDir, entryHtmlPath, projectType } = req.body || {};

        if (!repoUrl) {
            return res.status(400).json({
                success: false,
                error: "GitHub repository URL (repoUrl) is required."
            });
        }

        console.log(`[GitHub Route] Deploy request received for ${repoUrl} (type: ${projectType}, entryHtmlPath: ${entryHtmlPath})`);

        const result = await githubService.deployRepository({
            repoUrl,
            branch: branch || "main",
            customBuildCommand,
            customOutputDir,
            entryHtmlPath: entryHtmlPath || "index.html",
            projectType: projectType || "auto"
        });

        return res.json({
            success: true,
            data: result
        });
    } catch (error) {
        console.error("[GitHub Deploy Error]:", error.message);
        return res.status(500).json({
            success: false,
            error: error.message || "Failed to deploy GitHub repository."
        });
    }
});

module.exports = router;
