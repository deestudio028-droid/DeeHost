class AIAnalyzerService {
    /**
     * Perform lightweight rule-based deployment analysis
     * @param {Object} scanData Data from projectScannerService
     * @param {Object} frameworkData Data from frameworkDetectorService
     */
    async analyzeDeployment(scanData, frameworkData) {
        const framework = frameworkData?.framework || "Unknown";
        const buildCommand = this._guessBuildCommand(framework);
        const outputFolder = this._guessOutputFolder(framework);
        const problems = this._detectProblems(scanData, frameworkData);
        const optimizations = this._getOptimizationSuggestions(scanData, frameworkData);

        return {
            beginnerExplanation: `This project is identified as a ${framework} application containing ${scanData.fileCount || 0} file(s). It has been prepared for hosting and deployment verification.`,
            deploymentProblems: problems,
            optimizationSuggestions: optimizations,
            deploymentAdvice: `Verify build artifacts and public asset pathways before going live with your ${framework} deployment.`,
            recommendedBuildCommand: buildCommand,
            recommendedOutputFolder: outputFolder
        };
    }

    _guessBuildCommand(framework) {
        const value = String(framework || "").toLowerCase();

        if (value.includes("next")) return "npm run build";
        if (value.includes("react") || value.includes("vue") || value.includes("vite")) return "npm run build";
        if (value.includes("express") || value.includes("node")) return "npm start";
        if (value.includes("python")) return "python app.py";
        if (value.includes("static")) return "No build command required";

        return "npm run build";
    }

    _guessOutputFolder(framework) {
        const value = String(framework || "").toLowerCase();

        if (value.includes("next")) return ".next";
        if (value.includes("vite")) return "dist";
        if (value.includes("react") || value.includes("vue")) return "build";
        if (value.includes("python")) return "dist";
        if (value.includes("static")) return ".";

        return "dist";
    }

    _detectProblems(scanData, frameworkData) {
        const problems = [];
        const { importantFiles } = scanData;

        if (!importantFiles.hasIndexHtml && !importantFiles.hasPackageJson) {
            problems.push({
                severity: "high",
                problem: "Missing entry point file (index.html or package.json)",
                fix: "Ensure an index.html file or package.json configuration exists in the project root."
            });
        }

        if (frameworkData.status === "needs_fixes") {
            problems.push({
                severity: "medium",
                problem: "Server-side dynamic framework detected (e.g. Express.js)",
                fix: "Ensure server entry point and static export or proxy settings are configured."
            });
        }

        return problems;
    }

    _getOptimizationSuggestions(scanData, frameworkData) {
        const suggestions = [];
        const { importantFiles } = scanData;

        if (!importantFiles.hasReadme) {
            suggestions.push("Add a README.md file to document project setup and deployment steps.");
        }

        suggestions.push("Ensure image and asset references use relative paths for streaming compatibility.");
        suggestions.push("Minify HTML, CSS, and JS assets prior to deployment for optimal load performance.");

        return suggestions;
    }
}

module.exports = new AIAnalyzerService();
