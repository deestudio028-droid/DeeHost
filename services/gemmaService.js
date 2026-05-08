const { Ollama } = require("ollama");

class GemmaService {
    constructor() {
        this.client = null;
        this.modelName = null;
    }

    async analyzeDeployment(scanData, frameworkData) {
        const fallback = this._createFallbackResponse(frameworkData);

        try {
            const client = this._getClient();
            const prompt = this._buildPrompt(scanData, frameworkData);

            const result = await client.chat({
                model: this._getModelName(),
                format: "json",
                stream: false,
                keep_alive: "5m",
                options: {
                    temperature: 0.2,
                    top_p: 0.9,
                    num_predict: 1024
                },
                messages: [
                    {
                        role: "system",
                        content: [
                            "You are DEEHOST AI Deployment Analyzer.",
                            "You are NOT a chatbot.",
                            "Analyze deployment readiness.",
                            "Explain simply for beginners.",
                            "Use only provided project information.",
                            "Do not hallucinate.",
                            "Return ONLY valid JSON.",
                            "No markdown."
                        ].join(" ")
                    },
                    {
                        role: "user",
                        content: prompt
                    }
                ]
            });

            const text = result?.message?.content || "";
            const parsed = this._safeParseJson(text);

            if (!parsed) {
                console.warn("[Gemma] Invalid JSON response. Using fallback.");
                return fallback;
            }

            return this._normalizeResponse(parsed, fallback);
        } catch (error) {
            console.warn("[Gemma] Analysis failed. Using fallback.", error.message);
            return fallback;
        }
    }

    _getClient() {
        if (!this.client) {
            this.client = new Ollama({
                host: process.env.OLLAMA_HOST || "http://127.0.0.1:11434"
            });
        }

        return this.client;
    }

    _getModelName() {
        const modelName = process.env.OLLAMA_MODEL || "gemma3:4b";

        if (this.modelName !== modelName) {
            this.modelName = modelName;
        }

        return modelName;
    }

    _buildPrompt(scanData, frameworkData) {
        const context = {
            detectedFramework: frameworkData.framework,
            readinessScore: frameworkData.score,
            status: frameworkData.status,
            folderId: scanData.folderId,
            fileCount: scanData.fileCount,
            folderStructure: (scanData.files || []).slice(0, 80),
            importantFiles: {
                packageJson: this._getJsonSummary(scanData.fileContents?.["package.json"]),
                requirementsTxt: this._getTextSnippet(scanData.fileContents?.["requirements.txt"], 1200),
                viteConfigJs: this._getTextSnippet(scanData.fileContents?.["vite.config.js"], 1200),
                readme: this._getTextSnippet(scanData.fileContents?.["README.md"], 2000)
            }
        };

        return [
            "You are DEEHOST AI Deployment Analyzer.",
            "You are NOT a chatbot.",
            "Analyze deployment readiness using only the provided project information.",
            "Explain simply for beginners.",
            "Do not hallucinate or guess missing files or settings.",
            "Return ONLY valid JSON.",
            "No markdown.",
            "Use this exact JSON shape:",
            "{\"beginnerExplanation\":\"...\",\"deploymentProblems\":[{\"severity\":\"high\",\"problem\":\"...\",\"fix\":\"...\"}],\"optimizationSuggestions\":[\"...\"],\"deploymentAdvice\":\"...\",\"recommendedBuildCommand\":\"...\",\"recommendedOutputFolder\":\"...\"}",
            "Project context:",
            JSON.stringify(context)
        ].join("\n");
    }

    _normalizeResponse(parsed, fallback) {
        return {
            beginnerExplanation: this._asString(parsed.beginnerExplanation, fallback.beginnerExplanation),
            deploymentProblems: this._asProblemArray(parsed.deploymentProblems, fallback.deploymentProblems),
            optimizationSuggestions: this._asStringArray(parsed.optimizationSuggestions, fallback.optimizationSuggestions),
            deploymentAdvice: this._asString(parsed.deploymentAdvice, fallback.deploymentAdvice),
            recommendedBuildCommand: this._asString(parsed.recommendedBuildCommand, fallback.recommendedBuildCommand),
            recommendedOutputFolder: this._asString(parsed.recommendedOutputFolder, fallback.recommendedOutputFolder)
        };
    }

    _createFallbackResponse(frameworkData) {
        const framework = frameworkData?.framework || "Unknown";
        const buildCommand = this._guessBuildCommand(framework);
        const outputFolder = this._guessOutputFolder(framework);

        return {
            beginnerExplanation: `I could not complete the AI analysis, but this project looks like a ${framework} app and should be checked for build and deployment settings.`,
            deploymentProblems: [],
            optimizationSuggestions: [],
            deploymentAdvice: `Check the build output, environment variables, and hosting settings before deploying the ${framework} project.`,
            recommendedBuildCommand: buildCommand,
            recommendedOutputFolder: outputFolder
        };
    }

    async healthCheck() {
        try {
            const client = this._getClient();
            const response = await client.chat({
                model: this._getModelName(),
                stream: false,
                keep_alive: "1m",
                options: {
                    temperature: 0,
                    num_predict: 32
                },
                messages: [
                    {
                        role: "system",
                        content: "Return only JSON."
                    },
                    {
                        role: "user",
                        content: "Return {\"status\":\"ok\"}."
                    }
                ]
            });

            const parsed = this._safeParseJson(response?.message?.content || "");
            return Boolean(parsed && parsed.status === "ok");
        } catch (error) {
            console.warn("[Gemma] Health check failed.", error.message);
            return false;
        }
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

    _getJsonSummary(text) {
        if (!text) {
            return "";
        }

        try {
            const parsed = JSON.parse(text);
            return JSON.stringify({
                name: parsed.name || "",
                scripts: parsed.scripts || {},
                dependencies: parsed.dependencies || {},
                devDependencies: parsed.devDependencies || {},
                engines: parsed.engines || {}
            });
        } catch (error) {
            return this._getTextSnippet(text, 1200);
        }
    }

    _getTextSnippet(text, limit) {
        if (!text) {
            return "";
        }

        return String(text).trim().slice(0, limit);
    }

    _safeParseJson(text) {
        if (!text) {
            return null;
        }

        const cleaned = String(text)
            .trim()
            .replace(/^```json\s*/i, "")
            .replace(/^```\s*/i, "")
            .replace(/```\s*$/i, "");

        try {
            return JSON.parse(cleaned);
        } catch (error) {
            const start = cleaned.indexOf("{");
            const end = cleaned.lastIndexOf("}");

            if (start !== -1 && end !== -1 && end > start) {
                try {
                    return JSON.parse(cleaned.slice(start, end + 1));
                } catch (nestedError) {
                    return null;
                }
            }

            return null;
        }
    }

    _asString(value, fallback) {
        if (typeof value === "string" && value.trim()) {
            return value.trim();
        }

        return fallback;
    }

    _asStringArray(value, fallback) {
        if (Array.isArray(value)) {
            const items = value
                .map(item => (typeof item === "string" ? item.trim() : ""))
                .filter(Boolean);

            if (items.length > 0) {
                return items;
            }
        }

        return fallback;
    }

    _asProblemArray(value, fallback) {
        if (Array.isArray(value)) {
            const items = value
                .map(item => ({
                    severity: this._asString(item?.severity, "medium"),
                    problem: this._asString(item?.problem, ""),
                    fix: this._asString(item?.fix, "")
                }))
                .filter(item => item.problem && item.fix);

            if (items.length > 0) {
                return items;
            }
        }

        return fallback;
    }
}

module.exports = new GemmaService();