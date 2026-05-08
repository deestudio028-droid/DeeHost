# DEEHOST: AI Deployment Analyzer - Production Implementation

Complete, copy-paste ready service files and configuration.

---

## 📋 File Checklist

Create these files in order:

```
✅ services/gemmaService.js          (Core AI wrapper)
✅ services/promptTemplateService.js (Prompt templates)
✅ services/frameworkDetectorService.js (Framework detection)
✅ services/aiAnalyzerService.js     (Main orchestrator)
✅ routes/aiRoutes.js                (API endpoints)
✅ utils/responseFormatter.js        (Normalize responses)
✅ middleware/requireAuth.js         (Enhanced auth)
✅ config/frameworks.json            (Framework registry)
✅ .env                              (Configuration)
✅ Update: server.js                 (Add routes)
✅ Update: package.json              (Add dependency)
```

---

## 🔧 IMPLEMENTATION

### FILE 1: services/gemmaService.js

```javascript
// services/gemmaService.js
// Core Gemma 4 API wrapper

const { GoogleGenerativeAI } = require("@google/generative-ai");

class GemmaService {
    constructor() {
        // Initialize on first use (lazy loading)
        this.genAI = null;
        this.model = null;
    }

    /**
     * Initialize AI client (called once)
     */
    _initialize() {
        if (!this.genAI) {
            if (!process.env.GEMMA_API_KEY) {
                throw new Error("GEMMA_API_KEY not set in .env");
            }

            this.genAI = new GoogleGenerativeAI(process.env.GEMMA_API_KEY);
            this.model = this.genAI.getGenerativeModel({
                model: "gemini-2.0-flash" // Latest & fastest
            });
        }
        return this.model;
    }

    /**
     * Send prompt to Gemma and get response
     * @param {string} prompt - Analysis prompt
     * @param {object} options - Configuration options
     * @returns {Promise<string>} Gemma response
     */
    async analyzeWithGemma(prompt, options = {}) {
        try {
            const model = this._initialize();

            const { temperature = 0.7, maxTokens = 2048, timeout = 30000 } = options;

            // Create request with timeout
            const analysisPromise = model.generateContent(prompt, {
                generationConfig: {
                    temperature,
                    maxOutputTokens: maxTokens
                }
            });

            // Implement timeout
            const timeoutPromise = new Promise((_, reject) =>
                setTimeout(() => reject(new Error("Analysis timeout")), timeout)
            );

            const result = await Promise.race([analysisPromise, timeoutPromise]);

            return result.response.text();

        } catch (error) {
            console.error("[Gemma Error]:", {
                message: error.message,
                timestamp: new Date().toISOString()
            });

            throw new Error(`Gemma API Error: ${error.message}`);
        }
    }

    /**
     * Parse JSON from Gemma response
     * Handles cases where Gemma wraps JSON in markdown
     */
    parseJSONResponse(text) {
        try {
            // Try direct parse first
            return JSON.parse(text);
        } catch (e) {
            // Extract JSON from markdown (```json...```)
            const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
            if (jsonMatch) {
                try {
                    return JSON.parse(jsonMatch[1]);
                } catch (e2) {
                    // Fallback: find any JSON object
                    const objectMatch = text.match(/\{[\s\S]*\}/);
                    if (objectMatch) {
                        return JSON.parse(objectMatch[0]);
                    }
                }
            }

            console.warn("[Parse Warning] Could not parse JSON from response");
            return null;
        }
    }

    /**
     * Stream response for real-time output
     * (Future: for websocket streaming to client)
     */
    async analyzeStreamGemma(prompt, options = {}) {
        try {
            const model = this._initialize();

            const { temperature = 0.7, maxTokens = 2048 } = options;

            const result = await model.generateContentStream(prompt, {
                generationConfig: {
                    temperature,
                    maxOutputTokens: maxTokens
                }
            });

            let fullText = "";
            for await (const chunk of result.stream) {
                fullText += chunk.text();
            }

            return fullText;

        } catch (error) {
            console.error("[Stream Error]:", error.message);
            throw error;
        }
    }

    /**
     * Health check for Gemma service
     */
    async healthCheck() {
        try {
            const model = this._initialize();

            // Simple test prompt
            const result = await model.generateContent("Say OK");
            return result.response.text().includes("OK");

        } catch (error) {
            console.error("[Health Check Failed]:", error.message);
            return false;
        }
    }
}

// Singleton instance
module.exports = new GemmaService();
```

---

### FILE 2: services/promptTemplateService.js

```javascript
// services/promptTemplateService.js
// Curated prompt templates for Gemma

class PromptTemplateService {
    /**
     * Framework detection prompt
     * Conservative: Only identify frameworks it's very confident about
     */
    getFrameworkDetectionPrompt(fileData) {
        const fileList = fileData.fileList.slice(0, 30).join(", ");
        const packageJson = fileData.packageJson 
            ? fileData.packageJson.substring(0, 1500) 
            : "Not found";

        return `Analyze this project and identify the primary framework/platform.

PROJECT FILES (first 30):
${fileList}

PACKAGE.JSON CONTENT:
\`\`\`
${packageJson}
\`\`\`

Based on the files and dependencies, respond with ONLY a JSON object (no markdown, no extra text):
\`\`\`json
{
    "framework": "React | Vue | Next.js | Svelte | Node.js | Python | Static | Unknown",
    "confidence": 0-100,
    "version": "detected version or 'unknown'",
    "reasoning": "one sentence explanation"
}
\`\`\`

Be conservative: only identify frameworks you are very confident about.`;
    }

    /**
     * Issue analysis prompt
     * Focused on deployment-specific problems
     */
    getIssueAnalysisPrompt(fileData, frameworkInfo) {
        const fileList = fileData.fileList.join(", ");

        return `You are a deployment expert. Analyze this project for deployment issues.

FRAMEWORK: ${frameworkInfo.framework} (confidence: ${frameworkInfo.confidence}%)
FILES: ${fileList}

Check for these issues:
1. Missing required files (package.json, index.html, etc.)
2. Invalid or incomplete configuration
3. Outdated or missing dependencies
4. Build/start script problems
5. Environment variable issues
6. Security risks (exposed keys, insecure configs)
7. Performance problems

Respond with ONLY a JSON object:
\`\`\`json
{
    "criticalIssues": [
        {"issue": "description", "severity": "critical", "fix": "how to fix"}
    ],
    "warnings": [
        {"warning": "description", "fix": "suggestion"}
    ],
    "missingFiles": ["file1", "file2"],
    "suggestions": [
        {"suggestion": "optimization or best practice", "impact": "high/medium/low"}
    ]
}
\`\`\``;
    }

    /**
     * Recommendations generation prompt
     * Create actionable fix steps
     */
    getRecommendationsPrompt(fileData, frameworkInfo, analysis) {
        return `Create step-by-step fix recommendations for these deployment issues:

FRAMEWORK: ${frameworkInfo.framework}
ISSUES FOUND: ${JSON.stringify(analysis.issues || [])}
WARNINGS: ${JSON.stringify(analysis.warnings || [])}

For EACH issue/warning, provide:
1. Clear title
2. Why this matters
3. Step-by-step fix instructions (beginner-friendly)
4. Expected outcome

Respond with ONLY a JSON object:
\`\`\`json
{
    "recommendations": [
        {
            "title": "Fix Title",
            "description": "Why this matters",
            "priority": "critical/high/medium/low",
            "estimatedTime": "5 mins",
            "steps": [
                "Step 1 - exact command or action",
                "Step 2 - what to do",
                "Step 3 - verify it worked"
            ],
            "expectedOutcome": "what happens when fixed"
        }
    ]
}
\`\`\``;
    }

    /**
     * Project explanation prompt
     * Simple, beginner-friendly description
     */
    getExplanationPrompt(fileData, frameworkInfo) {
        const fileList = fileData.fileList.slice(0, 15).join(", ");

        return `Explain this project in simple terms for a beginner developer.

PROJECT FILES (main ones):
${fileList}${fileData.fileList.length > 15 ? "..." : ""}

FRAMEWORK: ${frameworkInfo.framework}

Write a 3-4 sentence explanation that covers:
1. What does this project do? (simple language)
2. What are the main parts? (no jargon)
3. How does deployment work?
4. One encouraging tip for the developer

Use extremely simple language. Avoid technical jargon. Be encouraging!

Answer in plain text (not JSON). Just a friendly explanation.`;
    }

    /**
     * Best practices prompt
     * Suggestions for optimization
     */
    getBestPracticesPrompt(fileData, frameworkInfo) {
        return `Suggest 3-5 best practices for optimizing this ${frameworkInfo.framework} project for deployment.

Consider:
- Performance
- Security
- Maintainability
- Scalability
- Developer experience

Respond with ONLY a JSON object:
\`\`\`json
{
    "bestPractices": [
        {
            "practice": "Practice name",
            "description": "What to do",
            "benefit": "why it matters",
            "difficulty": "easy/medium/hard"
        }
    ]
}
\`\`\``;
    }
}

module.exports = new PromptTemplateService();
```

---

### FILE 3: services/frameworkDetectorService.js

```javascript
// services/frameworkDetectorService.js
// Framework-specific detection and validation

const gemmaService = require("./gemmaService");
const promptTemplateService = require("./promptTemplateService");

class FrameworkDetectorService {
    /**
     * Detect framework using Gemma
     */
    async detectFramework(fileData) {
        try {
            const prompt = promptTemplateService.getFrameworkDetectionPrompt(fileData);

            const response = await gemmaService.analyzeWithGemma(prompt, {
                temperature: 0.3, // Lower temp for accuracy
                maxTokens: 512
            });

            const parsed = gemmaService.parseJSONResponse(response);

            if (!parsed) {
                return this._getFallbackFramework(fileData);
            }

            // Validate result
            return {
                framework: parsed.framework || "Unknown",
                confidence: Math.min(100, Math.max(0, parsed.confidence || 0)),
                version: parsed.version || "unknown",
                reasoning: parsed.reasoning || ""
            };

        } catch (error) {
            console.error("[Framework Detection Error]:", error.message);
            return this._getFallbackFramework(fileData);
        }
    }

    /**
     * Fallback detection using local heuristics
     */
    _getFallbackFramework(fileData) {
        const files = fileData.fileList || [];
        const hasPackageJson = files.includes("package.json");
        const hasIndexHtml = files.includes("index.html");

        // Check for framework indicators
        if (fileData.packageJson) {
            try {
                const pkg = JSON.parse(fileData.packageJson);
                const deps = pkg.dependencies || {};

                if (deps.react) return { framework: "React", confidence: 95, version: deps.react };
                if (deps.vue) return { framework: "Vue", confidence: 95, version: deps.vue };
                if (deps.next) return { framework: "Next.js", confidence: 95, version: deps.next };
                if (deps.express) return { framework: "Node.js", confidence: 90, version: deps.express };
                if (deps.django) return { framework: "Django", confidence: 90, version: deps.django };
            } catch (e) {
                // Continue to file-based detection
            }
        }

        // File-based detection
        if (hasIndexHtml && !hasPackageJson) {
            return { framework: "Static Site", confidence: 80, version: "N/A" };
        }

        if (files.some(f => f === "next.config.js")) {
            return { framework: "Next.js", confidence: 90, version: "unknown" };
        }

        if (files.some(f => f === "vite.config.js")) {
            return { framework: "Vite Project", confidence: 85, version: "unknown" };
        }

        // Default
        return {
            framework: "Unknown",
            confidence: 30,
            version: "unknown",
            reasoning: "Could not determine framework"
        };
    }

    /**
     * Get framework-specific requirements
     */
    getFrameworkRequirements(framework) {
        const requirements = {
            react: {
                requiredFiles: ["package.json"],
                optionalFiles: ["vite.config.js", ".babelrc", "public/index.html"],
                buildCommand: "npm run build",
                startCommand: "npm start",
                entryPoint: ["dist/", "build/"],
                requiredDeps: ["react", "react-dom"]
            },
            vue: {
                requiredFiles: ["package.json", "vite.config.js"],
                optionalFiles: ["src/App.vue", "src/main.js"],
                buildCommand: "npm run build",
                startCommand: "npm run dev",
                entryPoint: ["dist/"],
                requiredDeps: ["vue"]
            },
            "next.js": {
                requiredFiles: ["package.json", "next.config.js"],
                optionalFiles: ["tsconfig.json", "pages/"],
                buildCommand: "npm run build",
                startCommand: "npm run start",
                entryPoint: [".next/", "out/"],
                requiredDeps: ["next", "react"]
            },
            "node.js": {
                requiredFiles: ["package.json"],
                optionalFiles: ["server.js", "app.js", ".env.example"],
                buildCommand: "npm install",
                startCommand: "npm start",
                entryPoint: ["server.js", "index.js"],
                requiredDeps: []
            },
            "static": {
                requiredFiles: ["index.html"],
                optionalFiles: ["css/", "js/", "assets/"],
                buildCommand: "none",
                startCommand: "none",
                entryPoint: ["index.html"],
                requiredDeps: []
            }
        };

        const fw = Object.keys(requirements).find(key =>
            framework.toLowerCase().includes(key)
        );

        return requirements[fw] || requirements.static;
    }

    /**
     * Get deployment guide for framework
     */
    async getDeploymentGuide(framework) {
        try {
            const prompt = `Provide a beginner-friendly deployment guide for a ${framework} project.

Include:
1. Prerequisites
2. Build steps
3. Environment setup
4. Common issues and fixes

Respond with JSON:
\`\`\`json
{
    "framework": "${framework}",
    "steps": [
        {"number": 1, "title": "...", "description": "..."}
    ],
    "commonIssues": ["issue1"],
    "bestPractices": ["practice1"]
}
\`\`\``;

            const response = await gemmaService.analyzeWithGemma(prompt, { maxTokens: 1024 });
            return gemmaService.parseJSONResponse(response);

        } catch (error) {
            console.error("[Guide Generation Error]:", error.message);
            return null;
        }
    }
}

module.exports = new FrameworkDetectorService();
```

---

### FILE 4: services/aiAnalyzerService.js

```javascript
// services/aiAnalyzerService.js
// Main AI orchestrator - coordinates all analysis

const { getDrive } = require("./googleDriveService");
const gemmaService = require("./gemmaService");
const frameworkDetectorService = require("./frameworkDetectorService");
const promptTemplateService = require("./promptTemplateService");

class AIAnalyzerService {
    /**
     * Complete deployment analysis
     * Orchestrates all AI analysis steps
     */
    async analyzeDeployment(folderId, req) {
        const startTime = Date.now();
        const analysisLog = [];

        try {
            // Step 1: Fetch project files
            analysisLog.push("📁 Fetching project files...");
            const fileData = await this._fetchProjectFiles(folderId, req);
            analysisLog.push(`✅ Found ${fileData.files.length} files`);

            // Step 2: Detect framework
            analysisLog.push("🔍 Detecting framework...");
            const frameworkInfo = await frameworkDetectorService.detectFramework(fileData);
            analysisLog.push(`✅ Framework: ${frameworkInfo.framework} (${frameworkInfo.confidence}%)`);

            // Step 3: Analyze for issues (parallel with other analyses)
            analysisLog.push("⚠️ Analyzing for issues...");
            const analysis = await this._analyzeForIssues(fileData, frameworkInfo);

            // Step 4: Generate recommendations
            analysisLog.push("💡 Generating recommendations...");
            const recommendations = await this._generateRecommendations(fileData, frameworkInfo, analysis);

            // Step 5: Generate explanation
            analysisLog.push("📚 Generating explanation...");
            const explanation = await this._generateExplanation(fileData, frameworkInfo);

            // Step 6: Calculate readiness score
            const readinessScore = this._calculateReadinessScore(analysis, frameworkInfo);
            analysisLog.push(`✅ Readiness Score: ${readinessScore}/100`);

            // Compile final report
            const report = {
                timestamp: new Date().toISOString(),
                folderId,
                framework: frameworkInfo.framework,
                frameworkConfidence: frameworkInfo.confidence,
                readinessScore,
                issues: analysis.issues || [],
                warnings: analysis.warnings || [],
                missingFiles: analysis.missingFiles || [],
                recommendations,
                explanation,
                fileCount: fileData.files.length,
                detectedDeps: fileData.dependencies || [],
                analysisTime: `${Date.now() - startTime}ms`
            };

            console.log("[AI Analysis Complete]", {
                folderId,
                framework: frameworkInfo.framework,
                score: readinessScore,
                time: report.analysisTime
            });

            return report;

        } catch (error) {
            console.error("[AI Analysis Error]:", error.message);
            throw new Error(`Deployment analysis failed: ${error.message}`);
        }
    }

    /**
     * Fetch all project files from Google Drive
     */
    async _fetchProjectFiles(folderId, req) {
        try {
            const drive = await getDrive(req);

            let allFiles = [];
            let pageToken = null;

            // Paginate through all files
            do {
                const response = await drive.files.list({
                    q: `'${folderId}' in parents and trashed = false`,
                    fields: "files(id, name, mimeType, size)",
                    pageSize: 100,
                    pageToken,
                    spaces: "drive"
                });

                allFiles = allFiles.concat(response.data.files || []);
                pageToken = response.data.nextPageToken;
            } while (pageToken && allFiles.length < 500); // Limit to 500 files

            // Extract important files
            const fileData = {
                files: allFiles,
                fileList: allFiles.map(f => f.name),
                packageJson: null,
                configFiles: {},
                readmeContent: null,
                dependencies: []
            };

            // Fetch content of key files
            const keyFiles = [
                "package.json",
                "README.md",
                "vite.config.js",
                "webpack.config.js",
                "next.config.js",
                ".babelrc",
                "tsconfig.json"
            ];

            for (const file of allFiles) {
                if (file.size > 1000000) continue; // Skip large files

                if (file.name === "package.json") {
                    fileData.packageJson = await this._readDriveFile(drive, file.id);
                }

                if (["README.md", "readme.md", "README.txt", "README.rst"].includes(file.name)) {
                    fileData.readmeContent = await this._readDriveFile(drive, file.id);
                }

                if (keyFiles.includes(file.name)) {
                    fileData.configFiles[file.name] = await this._readDriveFile(drive, file.id);
                }
            }

            // Extract dependencies
            if (fileData.packageJson) {
                try {
                    const pkg = JSON.parse(fileData.packageJson);
                    fileData.dependencies = [
                        ...Object.keys(pkg.dependencies || {}),
                        ...Object.keys(pkg.devDependencies || {})
                    ];
                } catch (e) {
                    console.warn("[Parse Warning] Invalid package.json");
                }
            }

            return fileData;

        } catch (error) {
            console.error("[File Fetch Error]:", error.message);
            throw error;
        }
    }

    /**
     * Read file from Google Drive
     */
    async _readDriveFile(drive, fileId) {
        try {
            const response = await drive.files.get({
                fileId,
                alt: "media"
            }, { responseType: "text" });

            // Limit to first 5000 chars
            return (response.data || "").substring(0, 5000);

        } catch (error) {
            return ""; // Silently fail
        }
    }

    /**
     * Analyze for deployment issues
     */
    async _analyzeForIssues(fileData, frameworkInfo) {
        try {
            const prompt = promptTemplateService.getIssueAnalysisPrompt(fileData, frameworkInfo);

            const response = await gemmaService.analyzeWithGemma(prompt, {
                temperature: 0.3,
                maxTokens: 1024
            });

            const parsed = gemmaService.parseJSONResponse(response);

            return parsed || {
                criticalIssues: [],
                warnings: [],
                missingFiles: []
            };

        } catch (error) {
            console.error("[Issue Analysis Error]:", error.message);
            return {
                criticalIssues: [],
                warnings: ["AI analysis unavailable"],
                missingFiles: []
            };
        }
    }

    /**
     * Generate fix recommendations
     */
    async _generateRecommendations(fileData, frameworkInfo, analysis) {
        try {
            const prompt = promptTemplateService.getRecommendationsPrompt(
                fileData,
                frameworkInfo,
                analysis
            );

            const response = await gemmaService.analyzeWithGemma(prompt, {
                maxTokens: 2048
            });

            const parsed = gemmaService.parseJSONResponse(response);
            return parsed?.recommendations || [];

        } catch (error) {
            console.error("[Recommendations Error]:", error.message);
            return [];
        }
    }

    /**
     * Generate beginner-friendly explanation
     */
    async _generateExplanation(fileData, frameworkInfo) {
        try {
            const prompt = promptTemplateService.getExplanationPrompt(fileData, frameworkInfo);

            return await gemmaService.analyzeWithGemma(prompt, {
                temperature: 0.8,
                maxTokens: 512
            });

        } catch (error) {
            console.error("[Explanation Error]:", error.message);
            return "Unable to generate explanation. Please try again later.";
        }
    }

    /**
     * Calculate readiness score (0-100)
     * Formula:
     *   Start: 100
     *   -10 per critical issue
     *   -5 per warning
     *   -20 per missing critical file
     *   -15/-20 for low framework confidence
     */
    _calculateReadinessScore(analysis, frameworkInfo) {
        let score = 100;

        // Framework confidence
        if (frameworkInfo.confidence < 70) score -= 15;
        if (frameworkInfo.confidence < 50) score -= 20;

        // Issues deduction
        const criticalCount = Array.isArray(analysis.issues) ? analysis.issues.length : 0;
        const warningCount = Array.isArray(analysis.warnings) ? analysis.warnings.length : 0;

        score -= criticalCount * 10;
        score -= warningCount * 5;

        // Missing critical files
        const criticalMissing = (analysis.missingFiles || []).filter(f =>
            ["package.json", "index.html", "server.js"].includes(f)
        );
        score -= criticalMissing.length * 20;

        // Ensure 0-100 range
        return Math.max(0, Math.min(100, score));
    }
}

module.exports = new AIAnalyzerService();
```

---

### FILE 5: routes/aiRoutes.js

```javascript
// routes/aiRoutes.js
// API endpoints for AI deployment analysis

const express = require("express");
const router = express.Router();

const aiAnalyzerService = require("../services/aiAnalyzerService");
const frameworkDetectorService = require("../services/frameworkDetectorService");
const gemmaService = require("../services/gemmaService");

/**
 * Middleware: Require authentication
 */
const requireAuth = (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            error: "Authentication required"
        });
    }
    next();
};

/**
 * POST /api/ai/analyze
 * Analyze project before deployment
 *
 * Request:
 *   {
 *     "folderId": "google-drive-folder-id",
 *     "folderName": "project-name"
 *   }
 *
 * Response:
 *   {
 *     "success": true,
 *     "data": {
 *       "framework": "React",
 *       "readinessScore": 85,
 *       "issues": [...],
 *       ...
 *     }
 *   }
 */
router.post("/ai/analyze", requireAuth, async (req, res) => {
    try {
        const { folderId } = req.body;

        if (!folderId) {
            return res.status(400).json({
                success: false,
                error: "folderId is required"
            });
        }

        // Set timeout for long analysis
        req.setTimeout(60000); // 60 seconds

        console.log(`[API] Analysis requested for folder: ${folderId}`);

        const analysis = await aiAnalyzerService.analyzeDeployment(folderId, req);

        return res.json({
            success: true,
            data: analysis
        });

    } catch (error) {
        console.error("[API Error]:", error.message);

        return res.status(500).json({
            success: false,
            error: error.message || "Analysis failed. Please try again."
        });
    }
});

/**
 * GET /api/ai/guide/:framework
 * Get deployment guide for specific framework
 */
router.get("/ai/guide/:framework", async (req, res) => {
    try {
        const { framework } = req.params;

        const guide = await frameworkDetectorService.getDeploymentGuide(framework);

        if (!guide) {
            return res.status(404).json({
                success: false,
                error: "Guide not found for this framework"
            });
        }

        return res.json({
            success: true,
            data: guide
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            error: "Failed to generate guide"
        });
    }
});

/**
 * POST /api/ai/explain
 * Get beginner-friendly explanation of project
 */
router.post("/api/ai/explain", requireAuth, async (req, res) => {
    try {
        const { folderId } = req.body;

        if (!folderId) {
            return res.status(400).json({
                success: false,
                error: "folderId is required"
            });
        }

        const analysis = await aiAnalyzerService.analyzeDeployment(folderId, req);

        return res.json({
            success: true,
            data: {
                framework: analysis.framework,
                explanation: analysis.explanation,
                readinessScore: analysis.readinessScore
            }
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            error: "Failed to generate explanation"
        });
    }
});

/**
 * POST /api/ai/fix-suggestion
 * Get step-by-step fix for a specific issue
 */
router.post("/api/ai/fix-suggestion", requireAuth, async (req, res) => {
    try {
        const { issue, framework } = req.body;

        if (!issue) {
            return res.status(400).json({
                success: false,
                error: "issue is required"
            });
        }

        const prompt = `A developer has this deployment issue: "${issue}"

Framework: ${framework || "unknown"}

Provide clear, step-by-step fix instructions that a beginner can follow.
Be specific and actionable.
Keep it under 500 words.`;

        const response = await gemmaService.analyzeWithGemma(prompt, {
            maxTokens: 512
        });

        return res.json({
            success: true,
            data: {
                issue,
                solution: response
            }
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            error: "Failed to generate fix suggestion"
        });
    }
});

/**
 * GET /api/ai/health
 * Health check for AI service
 */
router.get("/ai/health", async (req, res) => {
    try {
        const isHealthy = await gemmaService.healthCheck();

        return res.json({
            success: true,
            data: {
                status: isHealthy ? "healthy" : "unhealthy",
                timestamp: new Date().toISOString()
            }
        });

    } catch (error) {
        return res.status(503).json({
            success: false,
            error: "AI service unavailable"
        });
    }
});

module.exports = router;
```

---

### FILE 6: config/frameworks.json

```json
{
  "react": {
    "name": "React",
    "displayName": "React Application",
    "requiredFiles": ["package.json"],
    "optionalFiles": ["vite.config.js", "webpack.config.js", ".babelrc", "public/index.html"],
    "buildCommand": "npm run build",
    "startCommand": "npm start",
    "entryPoint": ["dist/", "build/"],
    "requiredDeps": ["react", "react-dom"],
    "description": "Modern JavaScript library for building user interfaces"
  },
  "vue": {
    "name": "Vue",
    "displayName": "Vue Application",
    "requiredFiles": ["package.json", "vite.config.js"],
    "optionalFiles": ["src/App.vue", "src/main.js"],
    "buildCommand": "npm run build",
    "startCommand": "npm run dev",
    "entryPoint": ["dist/"],
    "requiredDeps": ["vue"],
    "description": "Progressive JavaScript framework for building interactive UIs"
  },
  "nextjs": {
    "name": "Next.js",
    "displayName": "Next.js Application",
    "requiredFiles": ["package.json", "next.config.js"],
    "optionalFiles": ["tsconfig.json", "pages/", "app/"],
    "buildCommand": "npm run build",
    "startCommand": "npm run start",
    "entryPoint": [".next/", "out/"],
    "requiredDeps": ["next", "react"],
    "description": "React framework for production with built-in optimization"
  },
  "nodejs": {
    "name": "Node.js",
    "displayName": "Node.js Server",
    "requiredFiles": ["package.json"],
    "optionalFiles": ["server.js", "app.js", "index.js", ".env.example"],
    "buildCommand": "npm install",
    "startCommand": "npm start",
    "entryPoint": ["server.js", "index.js", "app.js"],
    "requiredDeps": [],
    "description": "JavaScript runtime for server-side applications"
  },
  "static": {
    "name": "Static Site",
    "displayName": "Static HTML Website",
    "requiredFiles": ["index.html"],
    "optionalFiles": ["css/", "js/", "assets/", "images/"],
    "buildCommand": "none",
    "startCommand": "serve",
    "entryPoint": ["index.html", ""],
    "requiredDeps": [],
    "description": "Plain HTML, CSS, and JavaScript website"
  }
}
```

---

### FILE 7: middleware/requireAuth.js

```javascript
// middleware/requireAuth.js
// Enhanced authentication middleware

/**
 * Require user to be authenticated
 */
const requireAuth = (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            error: "Authentication required. Please login with Google."
        });
    }

    // Add timestamp
    req.user.lastActivity = Date.now();
    next();
};

/**
 * Optional: Check for specific scopes (future use)
 */
const requireScope = (scope) => {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ error: "Not authenticated" });
        }

        if (!req.user.scopes || !req.user.scopes.includes(scope)) {
            return res.status(403).json({ error: "Insufficient permissions" });
        }

        next();
    };
};

/**
 * Rate limiting middleware (basic)
 * Track requests per user
 */
const createRateLimiter = (maxRequests = 100, windowMs = 3600000) => {
    const userRequests = new Map();

    return (req, res, next) => {
        if (!req.user) return next();

        const userId = req.user.id;
        const now = Date.now();

        if (!userRequests.has(userId)) {
            userRequests.set(userId, []);
        }

        const requests = userRequests.get(userId);

        // Clean old requests
        const recentRequests = requests.filter(time => now - time < windowMs);

        if (recentRequests.length >= maxRequests) {
            return res.status(429).json({
                success: false,
                error: "Too many requests. Please try again later."
            });
        }

        recentRequests.push(now);
        userRequests.set(userId, recentRequests);

        next();
    };
};

module.exports = {
    requireAuth,
    requireScope,
    createRateLimiter
};
```

---

### FILE 8: .env

```bash
# Google OAuth Configuration
CLIENT_ID=your-google-oauth-client-id
CLIENT_SECRET=your-google-oauth-client-secret
CALLBACK_URL=http://localhost:3000/auth/google/callback

# Session Configuration
SESSION_SECRET=your-random-session-secret-key

# Gemma AI Configuration
GEMMA_API_KEY=your-api-key-from-aistudio.google.com

# Server Configuration
NODE_ENV=development
PORT=3000

# Optional: Logging
LOG_LEVEL=info
```

---

### UPDATE: package.json

Add this dependency:

```json
{
  "dependencies": {
    "@google/generative-ai": "^0.11.0"
  }
}
```

Install:
```bash
npm install @google/generative-ai
```

---

### UPDATE: server.js

Add this after other route imports:

```javascript
// Add with other route imports
const aiRoutes = require("./routes/aiRoutes");

// Add with other middleware/routes (before res.listen)
app.use("/api", aiRoutes);

// Optional: AI service health check on startup
const gemmaService = require("./services/gemmaService");
gemmaService.healthCheck().then(healthy => {
    console.log(`[Startup] Gemma AI Service: ${healthy ? "✅ OK" : "⚠️ NOT READY"}`);
});
```

---

## 🚀 Quick Setup Instructions

1. **Create all files** (copy-paste code above)
2. **Install dependency**
   ```bash
   npm install @google/generative-ai
   ```

3. **Get API Key**
   - Visit https://aistudio.google.com
   - Click "Create API Key"
   - Copy to .env

4. **Add to .env**
   ```
   GEMMA_API_KEY=your-key-here
   ```

5. **Update server.js** with route import

6. **Test endpoint**
   ```bash
   curl -X POST http://localhost:3000/api/ai/analyze \
     -H "Content-Type: application/json" \
     -d '{"folderId": "test-folder-id"}'
   ```

---

## ✅ Production Checklist

- [ ] All .js files created
- [ ] @google/generative-ai installed
- [ ] .env configured with GEMMA_API_KEY
- [ ] server.js updated with routes
- [ ] Test /api/ai/health endpoint
- [ ] Gemma API key working
- [ ] Error handling working
- [ ] Logging configured
- [ ] Rate limiting enabled
- [ ] Frontend integration tested
- [ ] Google Drive API working
- [ ] Authentication flows working

---

## 🎯 Next Steps

1. **Copy all service files** to your services/ folder
2. **Update server.js** to include new routes
3. **Test** with POST /api/ai/analyze
4. **Create frontend** to display results
5. **Deploy** to production

