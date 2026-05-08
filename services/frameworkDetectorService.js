class FrameworkDetectorService {
    /**
     * Detect framework using simple rule-based detection
     */
    detectFramework(scanData) {
        const { importantFiles, fileContents, files } = scanData;

        let framework = "Unknown";
        let score = 0;
        let confidence = "low";

        // Check for Next.js
        if (importantFiles.hasNextConfig) {
            framework = "Next.js";
            score = 95;
            confidence = "high";
            return { framework, score, confidence, status: "ready" };
        }

        // Check for package.json and parse dependencies
        if (importantFiles.hasPackageJson) {
            try {
                const pkg = JSON.parse(fileContents["package.json"]);
                const deps = { ...pkg.dependencies, ...pkg.devDependencies };

                // Check for React
                if (deps.react && importantFiles.hasViteConfig) {
                    framework = "Vite + React";
                    score = 90;
                    confidence = "high";
                    return { framework, score, confidence, status: "ready" };
                }

                if (deps.react) {
                    framework = "React";
                    score = 85;
                    confidence = "high";
                    return { framework, score, confidence, status: "ready" };
                }

                // Check for Vue
                if (deps.vue && importantFiles.hasViteConfig) {
                    framework = "Vite + Vue";
                    score = 90;
                    confidence = "high";
                    return { framework, score, confidence, status: "ready" };
                }

                if (deps.vue) {
                    framework = "Vue";
                    score = 85;
                    confidence = "high";
                    return { framework, score, confidence, status: "ready" };
                }

                // Check for Express
                if (deps.express) {
                    framework = "Express.js";
                    score = 80;
                    confidence = "high";
                    return { framework, score, confidence, status: "needs_fixes" };
                }

                // Check for just Vite
                if (importantFiles.hasViteConfig && !deps.react && !deps.vue) {
                    framework = "Vite";
                    score = 75;
                    confidence = "medium";
                    return { framework, score, confidence, status: "needs_review" };
                }

                // Has package.json but no specific framework
                if (Object.keys(deps).length > 0) {
                    framework = "Node.js";
                    score = 70;
                    confidence = "medium";
                    return { framework, score, confidence, status: "needs_review" };
                }

            } catch (e) {
                // JSON parse failed, continue to next detection
            }
        }

        // Check for Python
        if (importantFiles.hasRequirementsTxt) {
            framework = "Python";
            score = 65;
            confidence = "medium";
            return { framework, score, confidence, status: "needs_review" };
        }

        // Check for static HTML
        if (importantFiles.hasIndexHtml && !importantFiles.hasPackageJson) {
            framework = "Static HTML";
            score = 80;
            confidence = "high";
            return { framework, score, confidence, status: "ready" };
        }

        // Default: Unknown
        return {
            framework: "Unknown",
            score: 0,
            confidence: "low",
            status: "needs_analysis"
        };
    }

    /**
     * Calculate basic readiness score (0-100)
     */
    calculateReadinessScore(frameworkData, scanData) {
        let score = 50; // baseline

        const { importantFiles } = scanData;

        // Framework detected well
        if (frameworkData.confidence === "high") {
            score += 30;
        } else if (frameworkData.confidence === "medium") {
            score += 15;
        }

        // Has important files
        if (importantFiles.hasPackageJson) score += 10;
        if (importantFiles.hasReadme) score += 5;
        if (importantFiles.hasIndexHtml) score += 5;
        if (importantFiles.hasTsConfig) score += 5;

        // Status assessment
        if (frameworkData.status === "needs_fixes") {
            score -= 15;
        }

        return Math.min(100, Math.max(0, score));
    }
}

module.exports = new FrameworkDetectorService();
