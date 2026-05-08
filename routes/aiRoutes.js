const express = require("express");
const fs = require("fs-extra");
const path = require("path");

const projectScannerService = require("../services/projectScannerService");
const frameworkDetectorService = require("../services/frameworkDetectorService");
const gemmaService = require("../services/gemmaService");

const router = express.Router();
const reportsFile = path.join(__dirname, "../data/ai-reports.json");

const requireAuth = (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            error: "Login required"
        });
    }

    next();
};

router.post("/ai/analyze/:folderId", requireAuth, async (req, res) => {
    try {
        const { folderId } = req.params;

        if (!folderId) {
            return res.status(400).json({
                success: false,
                error: "folderId is required"
            });
        }

        console.log(`[AI] Starting analysis for folder: ${folderId}`);

        const scanData = await projectScannerService.scanProject(folderId, req);
        const frameworkData = frameworkDetectorService.detectFramework(scanData);
        const readinessScore = frameworkDetectorService.calculateReadinessScore(
            frameworkData,
            scanData
        );

        const gemmaResult = await gemmaService.analyzeDeployment(scanData, frameworkData);

        const report = {
            timestamp: new Date().toISOString(),
            folderId,
            userId: req.user.id || "anonymous",
            framework: frameworkData.framework,
            confidence: frameworkData.confidence,
            readinessScore,
            status: frameworkData.status,
            fileCount: scanData.fileCount,
            hasPackageJson: scanData.importantFiles.hasPackageJson,
            hasReadme: scanData.importantFiles.hasReadme,
            hasIndexHtml: scanData.importantFiles.hasIndexHtml,
            beginnerExplanation: gemmaResult.beginnerExplanation,
            deploymentProblems: gemmaResult.deploymentProblems,
            optimizationSuggestions: gemmaResult.optimizationSuggestions,
            deploymentAdvice: gemmaResult.deploymentAdvice,
            recommendedBuildCommand: gemmaResult.recommendedBuildCommand,
            recommendedOutputFolder: gemmaResult.recommendedOutputFolder
        };

        await saveAnalysisReport(report);

        console.log(`[AI] Analysis complete for ${folderId}. Score: ${readinessScore}/100`);

        return res.json({
            success: true,
            data: {
                framework: report.framework,
                readinessScore: report.readinessScore,
                status: report.status,
                beginnerExplanation: report.beginnerExplanation,
                deploymentProblems: report.deploymentProblems,
                optimizationSuggestions: report.optimizationSuggestions,
                deploymentAdvice: report.deploymentAdvice,
                recommendedBuildCommand: report.recommendedBuildCommand,
                recommendedOutputFolder: report.recommendedOutputFolder
            }
        });
    } catch (error) {
        console.error("[AI Analyze Error]", error.message);

        return res.status(500).json({
            success: false,
            error: error.message || "Analysis failed"
        });
    }
});

router.get("/ai/status/:folderId", requireAuth, async (req, res) => {
    try {
        const { folderId } = req.params;
        const reports = await loadAnalysisReports();

        const latest = reports
            .filter(report => report.folderId === folderId)
            .sort((left, right) => new Date(right.timestamp) - new Date(left.timestamp))[0];

        if (!latest) {
            return res.status(404).json({
                success: false,
                error: "No analysis found"
            });
        }

        return res.json({
            success: true,
            data: latest
        });
    } catch (error) {
        console.error("[AI Status Error]", error.message);

        return res.status(500).json({
            success: false,
            error: "Failed to get status"
        });
    }
});

async function saveAnalysisReport(report) {
    try {
        await fs.ensureDir(path.dirname(reportsFile));

        const reports = await loadAnalysisReports();
        reports.push(report);

        const trimmedReports = reports.slice(-100);
        await fs.writeJson(reportsFile, trimmedReports, { spaces: 2 });
    } catch (error) {
        console.warn("[AI Save Warning]", error.message);
    }
}

async function loadAnalysisReports() {
    try {
        if (!(await fs.pathExists(reportsFile))) {
            return [];
        }

        const content = await fs.readFile(reportsFile, "utf8");
        if (!content.trim()) {
            return [];
        }

        const parsed = JSON.parse(content);
        return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
        console.warn("[AI Load Warning]", error.message);
        return [];
    }
}

module.exports = router;
