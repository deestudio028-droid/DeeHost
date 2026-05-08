# DEEHOST: AI Deployment Analyzer - Code Implementation Guide

## 🔧 Step-by-Step Implementation

---

## STEP 1: Setup Gemma 4 Integration

### 1.1 Install Dependencies
```bash
npm install @google/generative-ai
```

### 1.2 Create gemmaService.js
```javascript
// services/gemmaService.js

const { GoogleGenerativeAI } = require("@google/generative-ai");

// Initialize Gemma
const genAI = new GoogleGenerativeAI(process.env.GEMMA_API_KEY);

const MODEL_NAME = "gemini-2.0-flash"; // Latest fast model
const model = genAI.getGenerativeModel({ model: MODEL_NAME });

class GemmaService {
    /**
     * Send analysis prompt to Gemma
     * @param {string} prompt - The analysis prompt
     * @param {object} context - Additional context
     * @returns {Promise<string>} - Gemma's response
     */
    async analyzeWithGemma(prompt, context = {}) {
        try {
            const { generationConfig, safetySettings } = this._getConfig(context);

            const chat = model.startChat({
                generationConfig,
                safetySettings,
                history: []
            });

            const response = await chat.sendMessage(prompt);
            return response.response.text();

        } catch (error) {
            console.error("[Gemma Error]:", error.message);
            throw new Error(`Gemma API Error: ${error.message}`);
        }
    }

    /**
     * Parse JSON from Gemma response
     */
    parseJSONResponse(text) {
        try {
            // Extract JSON from response (sometimes Gemma wraps it)
            const jsonMatch = text.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                return JSON.parse(jsonMatch[0]);
            }
            return null;
        } catch (error) {
            console.error("[Parse Error]:", error.message);
            return null;
        }
    }

    /**
     * Get model configuration
     */
    _getConfig(context = {}) {
        return {
            generationConfig: {
                temperature: 0.7, // Lower for analysis (more consistent)
                topP: 0.9,
                topK: 40,
                maxOutputTokens: 2048,
            },
            safetySettings: [
                {
                    category: "HARM_CATEGORY_HARASSMENT",
                    threshold: "BLOCK_NONE",
                },
                {
                    category: "HARM_CATEGORY_HATE_SPEECH",
                    threshold: "BLOCK_NONE",
                },
            ],
        };
    }

    /**
     * Stream response (for real-time output)
     */
    async analyzeStreamGemma(prompt, context = {}) {
        try {
            const { generationConfig } = this._getConfig(context);

            const result = await model.generateContentStream(prompt, {
                generationConfig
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
}

module.exports = new GemmaService();
```

---

## STEP 2: Create Framework Detector Service

### 2.1 frameworkDetectorService.js

```javascript
// services/frameworkDetectorService.js

const gemmaService = require("./gemmaService");
const promptTemplateService = require("./promptTemplateService");

class FrameworkDetectorService {
    /**
     * Detect framework from project files
     */
    async detectFramework(fileData) {
        try {
            // fileData = { packageJson, configFiles, readmeContent, fileList }

            const prompt = promptTemplateService.getFrameworkDetectionPrompt(fileData);

            const response = await gemmaService.analyzeWithGemma(prompt);
            const parsed = gemmaService.parseJSONResponse(response);

            return parsed || {
                framework: "unknown",
                confidence: 0,
                version: "unknown",
                reasoning: "Could not determine framework"
            };

        } catch (error) {
            console.error("[Framework Detection Error]:", error.message);
            return {
                framework: "unknown",
                confidence: 0,
                version: "unknown",
                reasoning: error.message
            };
        }
    }

    /**
     * Get framework-specific deployment guide
     */
    async getDeploymentGuide(framework) {
        const prompt = `
You are a deployment expert. Provide a beginner-friendly deployment guide for a ${framework} project.

Format your response as JSON:
{
    "framework": "${framework}",
    "steps": [
        {"number": 1, "title": "...", "description": "..."},
        ...
    ],
    "commonIssues": ["issue1", "issue2"],
    "bestPractices": ["practice1", "practice2"]
}

Keep explanations simple and actionable.`;

        try {
            const response = await gemmaService.analyzeWithGemma(prompt);
            return gemmaService.parseJSONResponse(response);
        } catch (error) {
            console.error("[Guide Generation Error]:", error.message);
            return null;
        }
    }

    /**
     * Get framework-specific requirements
     */
    getFrameworkRequirements(framework) {
        const requirements = {
            react: {
                requiredFiles: ["package.json", "package-lock.json"],
                optionalFiles: ["vite.config.js", "webpack.config.js", ".babelrc"],
                buildCommand: "npm run build",
                startCommand: "npm start",
                requiredDeps: ["react", "react-dom"],
                entryPoint: ["dist/index.html", "public/index.html"],
                environmentVars: ["REACT_APP_*"]
            },
            vue: {
                requiredFiles: ["package.json", "vite.config.js"],
                optionalFiles: ["nuxt.config.ts", "vite.config.ts"],
                buildCommand: "npm run build",
                startCommand: "npm run dev",
                requiredDeps: ["vue"],
                entryPoint: ["dist/index.html"],
                environmentVars: ["VITE_*"]
            },
            nextjs: {
                requiredFiles: ["package.json", "next.config.js"],
                optionalFiles: ["tsconfig.json", ".eslintrc.json"],
                buildCommand: "npm run build",
                startCommand: "npm run start",
                requiredDeps: ["next", "react"],
                entryPoint: [".next/static"],
                environmentVars: ["NEXT_PUBLIC_*"]
            },
            node: {
                requiredFiles: ["package.json", "server.js", "index.js", "app.js"],
                optionalFiles: [".env", "config.json"],
                buildCommand: "npm install",
                startCommand: "npm start",
                requiredDeps: ["express"],
                entryPoint: ["dist", "build"],
                environmentVars: ["PORT", "NODE_ENV"]
            },
            staticSite: {
                requiredFiles: ["index.html"],
                optionalFiles: ["css/style.css", "js/main.js", "favicon.ico"],
                buildCommand: "none",
                startCommand: "serve",
                requiredDeps: [],
                entryPoint: ["index.html", "public"],
                environmentVars: []
            }
        };

        return requirements[framework.toLowerCase()] || requirements.staticSite;
    }
}

module.exports = new FrameworkDetectorService();
```

---

## STEP 3: Create AI Analyzer Service

### 3.1 aiAnalyzerService.js

```javascript
// services/aiAnalyzerService.js

const { getDrive } = require("./googleDriveService");
const gemmaService = require("./gemmaService");
const frameworkDetectorService = require("./frameworkDetectorService");
const promptTemplateService = require("./promptTemplateService");

class AIAnalyzerService {
    /**
     * Complete deployment analysis
     * @param {string} folderId - Google Drive folder ID
     * @param {object} req - Express request (for auth)
     * @returns {Promise<object>} - Complete analysis report
     */
    async analyzeDeployment(folderId, req) {
        try {
            console.log(`[AI] Starting analysis for folder: ${folderId}`);

            // Step 1: Fetch project files
            const fileData = await this._fetchProjectFiles(folderId, req);
            console.log(`[AI] Fetched ${fileData.files.length} files`);

            // Step 2: Detect framework
            const frameworkInfo = await frameworkDetectorService.detectFramework(fileData);
            console.log(`[AI] Detected framework: ${frameworkInfo.framework}`);

            // Step 3: Analyze for issues
            const analysis = await this._analyzeForIssues(fileData, frameworkInfo);

            // Step 4: Generate recommendations
            const recommendations = await this._generateRecommendations(fileData, frameworkInfo, analysis);

            // Step 5: Calculate readiness score
            const readinessScore = this._calculateReadinessScore(analysis, frameworkInfo);

            // Step 6: Generate beginner explanation
            const explanation = await this._generateExplanation(fileData, frameworkInfo);

            // Compile final report
            const report = {
                timestamp: new Date().toISOString(),
                folderId,
                framework: frameworkInfo.framework,
                frameworkConfidence: frameworkInfo.confidence,
                readinessScore,
                issues: analysis.issues,
                warnings: analysis.warnings,
                missingFiles: analysis.missingFiles,
                recommendations,
                explanation,
                fileCount: fileData.files.length,
                detectedDeps: fileData.dependencies || []
            };

            console.log(`[AI] Analysis complete. Score: ${readinessScore}/100`);
            return report;

        } catch (error) {
            console.error("[AI Analysis Error]:", error.message);
            throw error;
        }
    }

    /**
     * Fetch project files from Google Drive
     */
    async _fetchProjectFiles(folderId, req) {
        try {
            const drive = await getDrive(req);

            // Get all files in folder
            let allFiles = [];
            let pageToken = null;

            do {
                const response = await drive.files.list({
                    q: `'${folderId}' in parents and trashed = false`,
                    fields: "files(id, name, mimeType, size)",
                    pageSize: 100,
                    pageToken
                });

                allFiles = allFiles.concat(response.data.files || []);
                pageToken = response.data.nextPageToken;
            } while (pageToken);

            // Parse important files
            const fileData = {
                files: allFiles,
                fileList: allFiles.map(f => f.name),
                packageJson: null,
                configFiles: {},
                readmeContent: null,
                dependencies: []
            };

            // Fetch key file contents
            for (const file of allFiles) {
                if (file.name === "package.json") {
                    fileData.packageJson = await this._readDriveFile(drive, file.id);
                }
                if (["README.md", "readme.md", "README.txt"].includes(file.name)) {
                    fileData.readmeContent = await this._readDriveFile(drive, file.id);
                }
                if (["vite.config.js", "webpack.config.js", "next.config.js", ".babelrc"].includes(file.name)) {
                    fileData.configFiles[file.name] = await this._readDriveFile(drive, file.id);
                }
            }

            // Extract dependencies from package.json
            if (fileData.packageJson) {
                try {
                    const pkg = JSON.parse(fileData.packageJson);
                    fileData.dependencies = Object.keys(pkg.dependencies || {});
                } catch (e) {
                    console.warn("[Parse Warning] Could not parse package.json");
                }
            }

            return fileData;

        } catch (error) {
            console.error("[File Fetch Error]:", error.message);
            throw error;
        }
    }

    /**
     * Read file content from Google Drive
     */
    async _readDriveFile(drive, fileId) {
        try {
            const response = await drive.files.get({
                fileId,
                alt: "media"
            }, { responseType: "text" });

            return response.data || "";
        } catch (error) {
            console.warn(`Could not read file ${fileId}:`, error.message);
            return "";
        }
    }

    /**
     * Analyze for deployment issues
     */
    async _analyzeForIssues(fileData, frameworkInfo) {
        try {
            const prompt = promptTemplateService.getIssueAnalysisPrompt(fileData, frameworkInfo);

            const response = await gemmaService.analyzeWithGemma(prompt);
            const parsed = gemmaService.parseJSONResponse(response);

            return parsed || {
                issues: [],
                warnings: [],
                missingFiles: []
            };

        } catch (error) {
            console.error("[Issue Analysis Error]:", error.message);
            return {
                issues: [],
                warnings: ["Could not complete AI analysis"],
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

            const response = await gemmaService.analyzeWithGemma(prompt);
            const parsed = gemmaService.parseJSONResponse(response);

            return parsed?.recommendations || [];

        } catch (error) {
            console.error("[Recommendations Error]:", error.message);
            return [];
        }
    }

    /**
     * Calculate readiness score (0-100)
     */
    _calculateReadinessScore(analysis, frameworkInfo) {
        let score = 100;

        // Deduct for framework confidence
        if (frameworkInfo.confidence < 70) score -= 15;
        if (frameworkInfo.confidence < 50) score -= 20;

        // Deduct for issues
        score -= (analysis.issues?.length || 0) * 10;
        score -= (analysis.warnings?.length || 0) * 5;

        // Deduct for missing critical files
        const criticalMissing = analysis.missingFiles?.filter(f => 
            ["package.json", "index.html"].includes(f)
        ) || [];
        score -= criticalMissing.length * 20;

        // Ensure score is 0-100
        return Math.max(0, Math.min(100, score));
    }

    /**
     * Generate beginner-friendly explanation
     */
    async _generateExplanation(fileData, frameworkInfo) {
        try {
            const prompt = promptTemplateService.getExplanationPrompt(fileData, frameworkInfo);

            const response = await gemmaService.analyzeWithGemma(prompt);
            return response || "Unable to generate explanation";

        } catch (error) {
            console.error("[Explanation Error]:", error.message);
            return "Unable to generate explanation";
        }
    }
}

module.exports = new AIAnalyzerService();
```

---

## STEP 4: Create Prompt Templates Service

### 4.1 promptTemplateService.js

```javascript
// services/promptTemplateService.js

class PromptTemplateService {
    /**
     * Framework detection prompt
     */
    getFrameworkDetectionPrompt(fileData) {
        const fileList = fileData.fileList.join(", ");
        const packageJson = fileData.packageJson ? fileData.packageJson.substring(0, 1000) : "Not found";
        const configFiles = Object.entries(fileData.configFiles || {})
            .map(([name, content]) => `${name}:\n${content?.substring(0, 500) || "empty"}`)
            .join("\n\n");

        return `You are an expert at detecting web frameworks from project structure.

Analyze this project and identify the framework:

FILES IN PROJECT:
${fileList}

PACKAGE.JSON (if present):
${packageJson}

CONFIG FILES:
${configFiles || "None detected"}

Based on the files and configuration, respond with ONLY valid JSON (no markdown, no extra text):
{
    "framework": "name (e.g., React, Vue, Next.js, Node.js, Static)",
    "confidence": 0-100,
    "version": "detected or unknown",
    "reasoning": "brief explanation"
}`;
    }

    /**
     * Issue analysis prompt
     */
    getIssueAnalysisPrompt(fileData, frameworkInfo) {
        const requirements = this._getFrameworkRequirements(frameworkInfo.framework);

        return `You are a deployment expert. Analyze this project for deployment issues.

FRAMEWORK: ${frameworkInfo.framework}
FILES: ${fileData.fileList.join(", ")}

REQUIREMENTS FOR ${frameworkInfo.framework.toUpperCase()}:
- Required: ${requirements.requiredFiles.join(", ")}
- Build: ${requirements.buildCommand}

Identify problems and respond with ONLY valid JSON:
{
    "criticalIssues": [
        {"issue": "description", "severity": "critical"}
    ],
    "warnings": [
        {"warning": "description"}
    ],
    "missingFiles": ["file1", "file2"],
    "suggestions": ["suggestion1", "suggestion2"]
}`;
    }

    /**
     * Recommendations prompt
     */
    getRecommendationsPrompt(fileData, frameworkInfo, analysis) {
        return `You are a helpful deployment advisor. Suggest fixes for these issues:

FRAMEWORK: ${frameworkInfo.framework}
ISSUES: ${JSON.stringify(analysis.issues)}
WARNINGS: ${JSON.stringify(analysis.warnings)}

Provide actionable fixes as JSON:
{
    "recommendations": [
        {
            "title": "Fix Title",
            "description": "What to do",
            "priority": "high/medium/low",
            "steps": ["step1", "step2"]
        }
    ]
}`;
    }

    /**
     * Explanation prompt
     */
    getExplanationPrompt(fileData, frameworkInfo) {
        return `Explain this project simply for a beginner developer.

PROJECT STRUCTURE:
${fileData.fileList.slice(0, 20).join(", ")}${fileData.fileList.length > 20 ? "..." : ""}

FRAMEWORK: ${frameworkInfo.framework}

Write a simple, 2-3 paragraph explanation that covers:
1. What this project does
2. Main parts (folders, key files)
3. How deployment works
4. One thing the developer should focus on

Use simple language, no jargon. Make it encouraging!`;
    }

    /**
     * Helper: Get framework requirements
     */
    _getFrameworkRequirements(framework) {
        const map = {
            react: {
                requiredFiles: ["package.json", "package-lock.json"],
                buildCommand: "npm run build",
                entryPoint: "dist/"
            },
            vue: {
                requiredFiles: ["package.json", "vite.config.js"],
                buildCommand: "npm run build",
                entryPoint: "dist/"
            },
            nextjs: {
                requiredFiles: ["package.json", "next.config.js"],
                buildCommand: "npm run build",
                entryPoint: ".next/"
            },
            node: {
                requiredFiles: ["package.json"],
                buildCommand: "npm install",
                entryPoint: "server.js"
            },
            static: {
                requiredFiles: ["index.html"],
                buildCommand: "none",
                entryPoint: "index.html"
            }
        };

        return map[framework?.toLowerCase()] || map.static;
    }
}

module.exports = new PromptTemplateService();
```

---

## STEP 5: Create API Routes

### 5.1 routes/aiRoutes.js

```javascript
// routes/aiRoutes.js

const express = require("express");
const router = express.Router();

const aiAnalyzerService = require("../services/aiAnalyzerService");
const frameworkDetectorService = require("../services/frameworkDetectorService");

// Middleware: Require authentication
const requireAuth = (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({ error: "Login required" });
    }
    next();
};

/**
 * POST /api/ai/analyze
 * Analyze a project before deployment
 */
router.post("/ai/analyze", requireAuth, async (req, res) => {
    try {
        const { folderId, folderName } = req.body;

        if (!folderId) {
            return res.status(400).json({ error: "folderId required" });
        }

        // Analysis might take a few seconds
        res.setHeader("Connection", "keep-alive");

        console.log(`[API] Analysis request for folder: ${folderId}`);

        const analysis = await aiAnalyzerService.analyzeDeployment(folderId, req);

        return res.json({
            success: true,
            data: analysis
        });

    } catch (error) {
        console.error("[API Error]:", error.message);
        return res.status(500).json({
            success: false,
            error: error.message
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
            return res.status(404).json({ error: "Guide not found" });
        }

        return res.json({
            success: true,
            data: guide
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * POST /api/ai/explain
 * Get human-friendly explanation of project
 */
router.post("/api/ai/explain", requireAuth, async (req, res) => {
    try {
        const { folderId } = req.body;

        if (!folderId) {
            return res.status(400).json({ error: "folderId required" });
        }

        // Quick explanation without full analysis
        const analysis = await aiAnalyzerService.analyzeDeployment(folderId, req);

        return res.json({
            success: true,
            data: {
                explanation: analysis.explanation,
                framework: analysis.framework,
                readinessScore: analysis.readinessScore
            }
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * POST /api/ai/fix-suggestion
 * Get suggestions to fix specific issues
 */
router.post("/api/ai/fix-suggestion", requireAuth, async (req, res) => {
    try {
        const { issue, framework } = req.body;

        if (!issue) {
            return res.status(400).json({ error: "issue required" });
        }

        const prompt = `A developer has this deployment issue: "${issue}"

Framework: ${framework || "unknown"}

Provide step-by-step fix instructions that are beginner-friendly.
Be specific and actionable.`;

        const gemmaService = require("../services/gemmaService");
        const response = await gemmaService.analyzeWithGemma(prompt);

        return res.json({
            success: true,
            data: {
                issue,
                suggestion: response
            }
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

module.exports = router;
```

---

## STEP 6: Update server.js

```javascript
// Add to server.js after other route imports

const aiRoutes = require("./routes/aiRoutes");

// Add this before res.listen()
app.use("/api", aiRoutes);

// Also add error handling middleware
app.use((err, req, res, next) => {
    console.error("[Server Error]:", err);
    res.status(500).json({
        error: "Internal server error",
        message: process.env.NODE_ENV === "development" ? err.message : undefined
    });
});
```

---

## STEP 7: Environment Setup

### 7.1 .env file additions

```
# Gemma AI Configuration
GEMMA_API_KEY=your-api-key-from-ai.google.com

# Existing variables (keep these)
CLIENT_ID=your-google-oauth-id
CLIENT_SECRET=your-google-oauth-secret
SESSION_SECRET=your-session-secret
```

### 7.2 Get API Key
1. Go to https://aistudio.google.com
2. Click "Create API Key"
3. Copy to .env as GEMMA_API_KEY

---

## STEP 8: Testing Examples

### 8.1 Test Framework Detection

```javascript
// test-framework-detection.js
const aiAnalyzerService = require("./services/aiAnalyzerService");

// Mock request with user
const mockReq = {
    user: { accessToken: "your-test-token" }
};

// Test with React project folder ID
aiAnalyzerService.analyzeDeployment("react-folder-id", mockReq)
    .then(analysis => console.log(JSON.stringify(analysis, null, 2)))
    .catch(error => console.error(error));
```

### 8.2 Test API Endpoint

```bash
curl -X POST http://localhost:3000/api/ai/analyze \
  -H "Content-Type: application/json" \
  -d '{"folderId": "your-folder-id", "folderName": "My Project"}'
```

---

## STEP 9: Frontend Integration (HTML Example)

```html
<!-- Add to your deployment page -->

<div id="ai-analysis" style="display: none;">
    <h2>🤖 AI Deployment Analysis</h2>
    
    <div class="analysis-card">
        <h3 id="framework-name">Framework: <span id="framework">Loading...</span></h3>
        
        <div class="readiness-score">
            <label>Deployment Readiness:</label>
            <div class="progress-bar">
                <div id="score-bar" class="progress"></div>
            </div>
            <span id="score-text">0/100</span>
        </div>

        <div class="issues-section">
            <h4>⚠️ Issues Found</h4>
            <ul id="issues-list"></ul>
        </div>

        <div class="recommendations-section">
            <h4>✨ Recommendations</h4>
            <ul id="recommendations-list"></ul>
        </div>

        <div class="explanation-section">
            <h4>📚 About Your Project</h4>
            <p id="explanation-text"></p>
        </div>
    </div>
</div>

<script>
async function analyzeProject(folderId) {
    try {
        const response = await fetch("/api/ai/analyze", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ folderId })
        });

        const result = await response.json();
        displayAnalysis(result.data);

    } catch (error) {
        console.error("Analysis failed:", error);
        alert("AI analysis failed: " + error.message);
    }
}

function displayAnalysis(analysis) {
    document.getElementById("ai-analysis").style.display = "block";
    document.getElementById("framework").textContent = analysis.framework;
    document.getElementById("score-text").textContent = `${analysis.readinessScore}/100`;
    document.getElementById("score-bar").style.width = analysis.readinessScore + "%";
    
    // Display issues
    const issuesList = document.getElementById("issues-list");
    issuesList.innerHTML = "";
    analysis.issues?.forEach(issue => {
        const li = document.createElement("li");
        li.textContent = typeof issue === "string" ? issue : issue.issue;
        issuesList.appendChild(li);
    });

    // Display recommendations
    const recList = document.getElementById("recommendations-list");
    recList.innerHTML = "";
    analysis.recommendations?.forEach(rec => {
        const li = document.createElement("li");
        li.textContent = typeof rec === "string" ? rec : rec.title;
        recList.appendChild(li);
    });

    // Display explanation
    document.getElementById("explanation-text").textContent = analysis.explanation;
}
</script>
```

---

## 🎯 Implementation Checklist

- [ ] Install `@google/generative-ai` package
- [ ] Get API key from ai.google.com
- [ ] Create gemmaService.js
- [ ] Create frameworkDetectorService.js
- [ ] Create aiAnalyzerService.js
- [ ] Create promptTemplateService.js
- [ ] Create aiRoutes.js
- [ ] Update server.js with routes
- [ ] Add environment variables
- [ ] Test with sample project folder
- [ ] Create frontend UI for results
- [ ] Add error handling
- [ ] Deploy and monitor

---

## 🚀 Quick Start Command

```bash
# 1. Install dependency
npm install @google/generative-ai

# 2. Add API key to .env
echo "GEMMA_API_KEY=your-key" >> .env

# 3. Copy all service files to services/
# 4. Copy aiRoutes.js to routes/
# 5. Update server.js with route import
# 6. Test: npm start

# Then call: POST /api/ai/analyze with folderId
```

