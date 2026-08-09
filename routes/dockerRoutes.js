const express = require("express");
const router = express.Router();
const dockerDeployService = require("../services/dockerDeployService");

router.post("/api/docker/deploy", async (req, res) => {
    try {
        const { repoUrl, branch, customPort, envVars } = req.body || {};

        if (!repoUrl) {
            return res.status(400).json({
                success: false,
                error: "GitHub repository URL (repoUrl) is required."
            });
        }

        console.log(`[Docker Route] Received deploy request for ${repoUrl}`);

        const result = await dockerDeployService.deployDockerContainer({
            repoUrl,
            branch: branch || "main",
            customPort,
            envVars
        });

        return res.json({
            success: true,
            data: result
        });
    } catch (error) {
        console.error("[Docker Deploy Error]:", error.message);
        return res.status(500).json({
            success: false,
            error: error.message || "Failed to deploy Docker container."
        });
    }
});

router.post("/api/docker/stop/:slug", async (req, res) => {
    try {
        const { slug } = req.params;
        const result = await dockerDeployService.stopContainer(slug);
        return res.json(result);
    } catch (error) {
        return res.status(500).json({ success: false, error: error.message });
    }
});

router.post("/api/docker/start/:slug", async (req, res) => {
    try {
        const { slug } = req.params;
        const result = await dockerDeployService.startContainer(slug);
        return res.json(result);
    } catch (error) {
        return res.status(500).json({ success: false, error: error.message });
    }
});

router.get("/api/docker/logs/:slug", async (req, res) => {
    try {
        const { slug } = req.params;
        const result = await dockerDeployService.getContainerLogs(slug);
        return res.json(result);
    } catch (error) {
        return res.status(500).json({ success: false, error: error.message });
    }
});

router.delete("/api/docker/remove/:slug", async (req, res) => {
    try {
        const { slug } = req.params;
        const result = await dockerDeployService.removeContainer(slug);
        return res.json(result);
    } catch (error) {
        return res.status(500).json({ success: false, error: error.message });
    }
});

module.exports = router;
