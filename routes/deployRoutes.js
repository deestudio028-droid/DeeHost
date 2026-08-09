const express = require("express");
const router = express.Router();

const fs = require("fs-extra");
const { getDrive } = require("../services/googleDriveService");
const dbService = require("../services/dbService");

const BASE_URL =
    process.env.NODE_ENV === "production"
        ? "https://deehost.onrender.com"
        : "http://localhost:3000";

function getProjectSlug(projectId) {
    return `project-${projectId}`;
}

// ======================================
// DEPLOYMENT REVIEW PAGE (AI REQUIRED)
// ======================================

router.get("/deploy/:folderId", async (req, res) => {
    try {
        if (!req.user) {
            return res.send("Login required");
        }

        const folderId = req.params.folderId;

        // Auto-redirect if site is already deployed
        const existingDep = await dbService.getDeploymentByFolderId(folderId);

        if (existingDep && req.query.redeploy !== "true") {
            return res.redirect(`/${existingDep.slug}`);
        }

        res.send(`
            <!doctype html>
            <html lang="en">
            <head>
                <meta charset="UTF-8" />
                <meta name="viewport" content="width=device-width, initial-scale=1.0" />
                <title>DEEHOST AI Deployment Workflow</title>
                <style>
                    :root {
                        --bg-1: #071018;
                        --bg-2: #0d1c2b;
                        --panel: rgba(16, 26, 39, 0.9);
                        --panel-border: rgba(140, 180, 214, 0.2);
                        --text-main: #eaf3ff;
                        --text-soft: #acc2d8;
                        --accent: #4fd1c5;
                    }

                    * {
                        box-sizing: border-box;
                    }

                    body {
                        margin: 0;
                        font-family: "Segoe UI", Tahoma, Geneva, Verdana, sans-serif;
                        color: var(--text-main);
                        background:
                            radial-gradient(circle at 15% 15%, rgba(79, 209, 197, 0.22), transparent 35%),
                            radial-gradient(circle at 85% 10%, rgba(59, 130, 246, 0.22), transparent 38%),
                            linear-gradient(135deg, var(--bg-1), var(--bg-2));
                        min-height: 100vh;
                        padding: 22px;
                    }

                    .container {
                        max-width: 980px;
                        margin: 0 auto;
                    }

                    .panel {
                        background: var(--panel);
                        border: 1px solid var(--panel-border);
                        border-radius: 18px;
                        backdrop-filter: blur(8px);
                    }

                    .hero {
                        padding: 22px;
                    }

                    .title {
                        margin: 0 0 9px;
                        font-size: 1.55rem;
                    }

                    .sub {
                        margin: 0;
                        color: var(--text-soft);
                        line-height: 1.5;
                    }

                    .meta {
                        margin-top: 12px;
                        color: var(--text-soft);
                        font-size: 0.9rem;
                    }

                    .workflow {
                        margin-top: 16px;
                        padding: 14px;
                        border-radius: 12px;
                        border: 1px solid rgba(79, 209, 197, 0.3);
                        background: rgba(79, 209, 197, 0.1);
                    }

                    .state {
                        display: flex;
                        align-items: center;
                        gap: 9px;
                        font-weight: 600;
                        max-height: 0;
                        opacity: 0;
                        overflow: hidden;
                        transform: translateY(6px);
                        transition: opacity 0.28s ease, transform 0.28s ease, max-height 0.28s ease;
                    }

                    .state.active {
                        max-height: 48px;
                        opacity: 1;
                        transform: translateY(0);
                    }

                    .dot {
                        width: 10px;
                        height: 10px;
                        border-radius: 50%;
                        background: var(--accent);
                        box-shadow: 0 0 0 rgba(79, 209, 197, 0.6);
                        animation: pulse 1.4s infinite;
                    }

                    @keyframes pulse {
                        0% {
                            box-shadow: 0 0 0 0 rgba(79, 209, 197, 0.6);
                        }
                        70% {
                            box-shadow: 0 0 0 10px rgba(79, 209, 197, 0);
                        }
                        100% {
                            box-shadow: 0 0 0 0 rgba(79, 209, 197, 0);
                        }
                    }

                    .error {
                        margin-top: 12px;
                        display: none;
                        padding: 12px;
                        border-radius: 10px;
                        border: 1px solid rgba(239, 68, 68, 0.45);
                        background: rgba(239, 68, 68, 0.14);
                        color: #ffd3d3;
                    }

                    .review-card {
                        display: none;
                        margin-top: 14px;
                        padding: 18px;
                    }

                    .thinking-timeline {
                        margin-top: 12px;
                        padding: 14px;
                        border-radius: 12px;
                        border: 1px solid rgba(79, 209, 197, 0.26);
                        background: rgba(9, 24, 39, 0.78);
                        transition: opacity 0.35s ease, transform 0.35s ease, max-height 0.35s ease, margin-top 0.35s ease;
                        max-height: 460px;
                        opacity: 1;
                        transform: translateY(0);
                        overflow: hidden;
                    }

                    .thinking-timeline.collapsed {
                        max-height: 0;
                        opacity: 0;
                        transform: translateY(-8px);
                        margin-top: 0;
                        padding-top: 0;
                        padding-bottom: 0;
                        border-width: 0;
                    }

                    .timeline-head {
                        display: flex;
                        flex-wrap: wrap;
                        justify-content: space-between;
                        align-items: center;
                        gap: 10px;
                        margin-bottom: 10px;
                    }

                    .timeline-brand {
                        display: flex;
                        align-items: center;
                        gap: 8px;
                        color: #ccf6ff;
                        font-weight: 600;
                        font-size: 0.95rem;
                    }

                    .ai-glow {
                        width: 10px;
                        height: 10px;
                        border-radius: 50%;
                        background: #4fd1c5;
                        box-shadow: 0 0 12px rgba(79, 209, 197, 0.88);
                        animation: aiPulse 1.4s ease-in-out infinite;
                    }

                    .confidence-chip {
                        border: 1px solid rgba(79, 209, 197, 0.42);
                        background: rgba(79, 209, 197, 0.12);
                        color: #d2fff6;
                        border-radius: 999px;
                        padding: 4px 10px;
                        font-size: 0.78rem;
                        font-weight: 600;
                    }

                    .timeline-list {
                        margin: 0;
                        padding: 0;
                        list-style: none;
                        display: grid;
                        gap: 8px;
                    }

                    .timeline-item {
                        display: flex;
                        align-items: center;
                        gap: 10px;
                        padding: 8px 10px;
                        border-radius: 9px;
                        border: 1px solid rgba(255, 255, 255, 0.08);
                        background: rgba(255, 255, 255, 0.02);
                        opacity: 0.45;
                        transform: translateX(-4px);
                        transition: opacity 0.22s ease, transform 0.22s ease, border-color 0.22s ease, box-shadow 0.22s ease;
                    }

                    .timeline-item.visible {
                        opacity: 0.9;
                        transform: translateX(0);
                    }

                    .timeline-item.current {
                        opacity: 1;
                        border-color: rgba(79, 209, 197, 0.6);
                        box-shadow: 0 0 18px rgba(79, 209, 197, 0.18);
                    }

                    .timeline-item.complete {
                        opacity: 0.88;
                        border-color: rgba(94, 234, 212, 0.45);
                    }

                    .timeline-item.complete .timeline-icon {
                        background: rgba(44, 182, 125, 0.22);
                        border-color: rgba(44, 182, 125, 0.56);
                    }

                    .timeline-item.success {
                        border-color: rgba(44, 182, 125, 0.62);
                        box-shadow: 0 0 20px rgba(44, 182, 125, 0.2);
                    }

                    .timeline-icon {
                        width: 28px;
                        height: 28px;
                        border-radius: 8px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        font-size: 0.92rem;
                        border: 1px solid rgba(255, 255, 255, 0.14);
                        background: rgba(255, 255, 255, 0.05);
                        flex-shrink: 0;
                    }

                    .timeline-text {
                        font-size: 0.92rem;
                        color: #d6e9fb;
                    }

                    @keyframes aiPulse {
                        0%,
                        100% {
                            box-shadow: 0 0 10px rgba(79, 209, 197, 0.45);
                            transform: scale(1);
                        }
                        50% {
                            box-shadow: 0 0 17px rgba(79, 209, 197, 0.95);
                            transform: scale(1.08);
                        }
                    }

                    .row {
                        display: flex;
                        flex-wrap: wrap;
                        gap: 13px;
                    }

                    .tile {
                        flex: 1 1 230px;
                        min-width: 215px;
                        padding: 12px;
                        border: 1px solid rgba(255, 255, 255, 0.12);
                        border-radius: 12px;
                        background: rgba(255, 255, 255, 0.03);
                    }

                    .label {
                        color: var(--text-soft);
                        font-size: 0.85rem;
                        margin-bottom: 6px;
                    }

                    .value {
                        font-size: 1.05rem;
                        font-weight: 600;
                    }

                    .status-badge {
                        display: inline-block;
                        border-radius: 999px;
                        padding: 5px 10px;
                        font-size: 0.82rem;
                        font-weight: 700;
                        text-transform: uppercase;
                    }

                    .status-ready {
                        border: 1px solid rgba(44, 182, 125, 0.6);
                        background: rgba(44, 182, 125, 0.2);
                        color: #b8ffd9;
                    }

                    .status-fixes {
                        border: 1px solid rgba(245, 179, 1, 0.6);
                        background: rgba(245, 179, 1, 0.2);
                        color: #ffefb9;
                    }

                    .status-blocked {
                        border: 1px solid rgba(239, 68, 68, 0.6);
                        background: rgba(239, 68, 68, 0.22);
                        color: #ffd6d6;
                    }

                    .section {
                        margin-top: 16px;
                        padding-top: 12px;
                        border-top: 1px dashed rgba(255, 255, 255, 0.18);
                    }

                    .section h3 {
                        margin: 0 0 8px;
                        font-size: 1rem;
                    }

                    .section p {
                        margin: 0;
                        line-height: 1.45;
                        color: #dce8f5;
                    }

                    .score-track {
                        height: 10px;
                        border-radius: 999px;
                        overflow: hidden;
                        background: rgba(255, 255, 255, 0.16);
                        margin-top: 7px;
                    }

                    .score-fill {
                        height: 100%;
                        width: 0%;
                        transition: width 0.35s ease;
                        background: linear-gradient(90deg, #38bdf8, #4fd1c5);
                    }

                    .list {
                        margin: 0;
                        padding-left: 18px;
                    }

                    .list li {
                        margin-bottom: 8px;
                        line-height: 1.45;
                    }

                    .problem {
                        margin-bottom: 10px;
                        padding: 9px;
                        border: 1px solid rgba(255, 255, 255, 0.12);
                        border-radius: 10px;
                        background: rgba(255, 255, 255, 0.03);
                    }

                    .problem strong {
                        display: block;
                        margin-bottom: 5px;
                    }

                    .severity {
                        display: inline-block;
                        margin-bottom: 6px;
                        font-size: 0.8rem;
                        border-radius: 999px;
                        padding: 3px 8px;
                        text-transform: uppercase;
                    }

                    .sev-high {
                        border: 1px solid rgba(239, 68, 68, 0.62);
                        background: rgba(239, 68, 68, 0.22);
                        color: #ffd6d6;
                    }

                    .sev-medium {
                        border: 1px solid rgba(245, 179, 1, 0.62);
                        background: rgba(245, 179, 1, 0.2);
                        color: #ffefb9;
                    }

                    .sev-low {
                        border: 1px solid rgba(79, 209, 197, 0.6);
                        background: rgba(79, 209, 197, 0.18);
                        color: #cbfff4;
                    }

                    .warning-card {
                        display: none;
                        margin-top: 14px;
                        padding: 12px;
                        border-radius: 12px;
                    }

                    .warning-severe {
                        border: 1px solid rgba(239, 68, 68, 0.55);
                        background: rgba(239, 68, 68, 0.16);
                        color: #ffd6d6;
                    }

                    .warning-non-severe {
                        border: 1px solid rgba(245, 179, 1, 0.55);
                        background: rgba(245, 179, 1, 0.14);
                        color: #ffefb9;
                    }

                    .actions {
                        margin-top: 16px;
                        display: flex;
                        flex-wrap: wrap;
                        gap: 10px;
                    }

                    .btn {
                        border: 0;
                        border-radius: 10px;
                        padding: 10px 16px;
                        font-weight: 600;
                        cursor: pointer;
                        transition: transform 0.12s ease, opacity 0.2s ease;
                    }

                    .btn:hover {
                        transform: translateY(-1px);
                    }

                    .btn:disabled {
                        opacity: 0.55;
                        transform: none;
                        cursor: not-allowed;
                    }

                    .btn-primary {
                        color: #042620;
                        background: var(--accent);
                    }

                    .btn-secondary {
                        color: var(--text-main);
                        background: rgba(255, 255, 255, 0.08);
                        border: 1px solid rgba(255, 255, 255, 0.18);
                    }

                    .success {
                        display: none;
                        margin-top: 14px;
                        padding: 16px;
                        border-radius: 12px;
                        border: 1px solid rgba(44, 182, 125, 0.55);
                        background: rgba(44, 182, 125, 0.16);
                    }

                    .success h2 {
                        margin: 0 0 8px;
                        font-size: 1.25rem;
                    }

                    .link-btn {
                        margin-top: 10px;
                        display: inline-block;
                        text-decoration: none;
                        color: #042620;
                        background: #9be7db;
                        border-radius: 10px;
                        padding: 10px 14px;
                        font-weight: 700;
                    }

                    .inline-code {
                        display: inline-block;
                        font-family: Consolas, "Courier New", monospace;
                        color: #c9f8ff;
                        border: 1px solid rgba(255, 255, 255, 0.12);
                        border-radius: 8px;
                        padding: 4px 8px;
                        background: rgba(15, 23, 42, 0.6);
                    }

                    @media (max-width: 640px) {
                        body {
                            padding: 14px;
                        }

                        .title {
                            font-size: 1.35rem;
                        }
                    }
                </style>
            </head>
            <body>
                <div class="container">
                    <section class="panel hero">
                        <h1 class="title">AI-Guided Deployment Workflow</h1>
                        <p class="sub">
                            DEEHOST is running a required Gemma pre-deployment review. Deployment will continue after your AI review confirmation.
                        </p>

                        <p class="meta">Folder ID: ${folderId}</p>

                        <div class="workflow">
                            <div id="stateScanning" class="state active">
                                <span class="dot"></span>
                                <span>AI deployment review is required</span>
                            </div>
                            <div id="stateAnalyzing" class="state">
                                <span class="dot"></span>
                                <span>Gemma is analyzing your project before deployment...</span>
                            </div>
                            <div id="stateReviewReady" class="state">
                                <span class="dot"></span>
                                <span>Deployment review completed. Ready to continue deployment.</span>
                            </div>
                            <div id="stateBlocked" class="state">
                                <span class="dot"></span>
                                <span>Deployment is blocked. Resolve required issues before continuing.</span>
                            </div>
                            <div id="stateSuccess" class="state">
                                <span class="dot"></span>
                                <span>Deployment completed successfully.</span>
                            </div>
                        </div>

                        <div id="errorBox" class="error"></div>

                        <section id="thinkingTimeline" class="thinking-timeline collapsed">
                            <div class="timeline-head">
                                <div class="timeline-brand">
                                    <span class="ai-glow"></span>
                                    <span>Powered by Local Gemma AI</span>
                                </div>
                                <div id="gemmaConfidence" class="confidence-chip">Gemma Confidence: 92%</div>
                            </div>
                            <ul id="timelineList" class="timeline-list"></ul>
                        </section>

                        <article id="reviewCard" class="panel review-card">
                            <div class="row">
                                <div class="tile">
                                    <div class="label">Detected Framework</div>
                                    <div id="frameworkValue" class="value">-</div>
                                </div>
                                <div class="tile">
                                    <div class="label">Status</div>
                                    <div id="statusBadge" class="status-badge">-</div>
                                </div>
                            </div>

                            <div class="section">
                                <h3>Readiness Score</h3>
                                <div id="scoreText" class="value">0/100</div>
                                <div class="score-track">
                                    <div id="scoreFill" class="score-fill"></div>
                                </div>
                            </div>

                            <div class="section">
                                <h3>Beginner Explanation</h3>
                                <p id="beginnerExplanation">-</p>
                            </div>

                            <div id="warningCard" class="warning-card"></div>

                            <div class="section">
                                <h3>Problems Found</h3>
                                <div id="deploymentProblems"></div>
                            </div>

                            <div class="section">
                                <h3>Optimization Suggestions</h3>
                                <ul id="optimizationSuggestions" class="list"></ul>
                            </div>

                            <div class="section">
                                <h3>Deployment Advice</h3>
                                <p id="deploymentAdvice">-</p>
                            </div>

                            <div class="row section">
                                <div class="tile">
                                    <div class="label">Recommended Build Command</div>
                                    <div id="buildCommand" class="inline-code">-</div>
                                </div>
                                <div class="tile">
                                    <div class="label">Recommended Output Folder</div>
                                    <div id="outputFolder" class="inline-code">-</div>
                                </div>
                            </div>

                            <div class="actions">
                                <button id="continueBtn" class="btn btn-primary" type="button">Continue Deployment</button>
                                <button id="fixLaterBtn" class="btn btn-secondary" type="button">Fix Later & Continue</button>
                            </div>
                        </article>

                        <section id="successBox" class="success">
                            <h2>Deployment Successful</h2>
                            <p>Your project is now hosted with AI-guided deployment intelligence.</p>
                            <a id="hostedLink" class="link-btn" href="#">Open Hosted Website</a>
                        </section>
                    </section>
                </div>

                <script>
                    const folderId = ${JSON.stringify(folderId)};

                    let latestAnalysis = null;
                    let hasSevereProblems = false;
                    let isBlockedByAI = false;

                    const stateScanning = document.getElementById("stateScanning");
                    const stateAnalyzing = document.getElementById("stateAnalyzing");
                    const stateReviewReady = document.getElementById("stateReviewReady");
                    const stateBlocked = document.getElementById("stateBlocked");
                    const stateSuccess = document.getElementById("stateSuccess");

                    const errorBox = document.getElementById("errorBox");
                    const reviewCard = document.getElementById("reviewCard");
                    const warningCard = document.getElementById("warningCard");
                    const successBox = document.getElementById("successBox");
                    const hostedLink = document.getElementById("hostedLink");
                    const thinkingTimeline = document.getElementById("thinkingTimeline");
                    const timelineList = document.getElementById("timelineList");
                    const gemmaConfidence = document.getElementById("gemmaConfidence");

                    const frameworkValue = document.getElementById("frameworkValue");
                    const statusBadge = document.getElementById("statusBadge");
                    const scoreText = document.getElementById("scoreText");
                    const scoreFill = document.getElementById("scoreFill");
                    const beginnerExplanation = document.getElementById("beginnerExplanation");
                    const deploymentProblems = document.getElementById("deploymentProblems");
                    const optimizationSuggestions = document.getElementById("optimizationSuggestions");
                    const deploymentAdvice = document.getElementById("deploymentAdvice");
                    const buildCommand = document.getElementById("buildCommand");
                    const outputFolder = document.getElementById("outputFolder");

                    const continueBtn = document.getElementById("continueBtn");
                    const fixLaterBtn = document.getElementById("fixLaterBtn");

                    const timelineStages = [
                        "Scanning project files...",
                        "Detecting framework...",
                        "Checking deployment readiness...",
                        "Searching for build output...",
                        "Validating deployment structure...",
                        "AI deployment review completed"
                    ];
                    const timelineStageIcons = ["🧠", "⚡", "🔍", "📦", "🛡", "✅"];

                    let timelineAutoTimer = null;
                    let timelineCurrentIndex = -1;

                    continueBtn.addEventListener("click", () => finalizeDeployment("continue"));
                    fixLaterBtn.addEventListener("click", () => finalizeDeployment("fix_later"));

                    runRequiredAIReview();

                    async function runRequiredAIReview() {
                        setState("scanning");
                        clearError();
                        clearWarning();
                        reviewCard.style.display = "none";
                        successBox.style.display = "none";
                        showThinkingTimeline();
                        startThinkingTimeline();

                        // Lightweight staged feedback to make workflow understandable for beginners.
                        await wait(700);
                        setState("analyzing");

                        try {
                            const response = await fetch('/api/ai/analyze/' + encodeURIComponent(folderId), {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' }
                            });

                            const result = await response.json();

                            if (!response.ok || !result.success || !result.data) {
                                throw new Error(result.error || 'Gemma review failed.');
                            }

                            latestAnalysis = result.data;
                            renderReview(result.data);
                            completeThinkingTimeline();
                            setState(isBlockedByAI ? "blocked" : "review_ready");
                            reviewCard.style.display = "block";
                        } catch (error) {
                            stopThinkingTimeline();
                            setState("blocked");
                            showError(error.message || "Could not run required Gemma deployment review.");
                        }
                    }

                    async function finalizeDeployment(mode) {
                        if (!latestAnalysis) {
                            setState("blocked");
                            showError("AI deployment review is required");
                            return;
                        }

                        if (isBlockedByAI) {
                            setState("blocked");
                            showError("Deployment is blocked by AI review findings.");
                            return;
                        }

                        clearError();
                        continueBtn.disabled = true;
                        fixLaterBtn.disabled = true;

                        try {
                            const response = await fetch('/deploy/' + encodeURIComponent(folderId) + '/confirm', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                    decision: mode,
                                    review: latestAnalysis
                                })
                            });

                            const result = await response.json();

                            if (!response.ok || !result.success) {
                                throw new Error(result.error || "Deployment failed.");
                            }

                            hostedLink.href = result.data.publicUrl;
                            setState("success");
                            successBox.style.display = "block";
                            reviewCard.style.display = "none";
                        } catch (error) {
                            setState("blocked");
                            showError(error.message || "Deployment could not be completed.");
                            continueBtn.disabled = false;
                            fixLaterBtn.disabled = hasSevereProblems;
                        }
                    }

                    function renderReview(data) {
                        clearError();
                        clearWarning();

                        const computedConfidence = Number.isFinite(data.readinessScore)
                            ? Math.max(70, Math.min(99, Math.round(data.readinessScore * 0.85 + 12)))
                            : 92;
                        gemmaConfidence.textContent = "Gemma Confidence: " + computedConfidence + "%";

                        frameworkValue.textContent = data.framework || "Unknown";

                        const safeScore = Number.isFinite(data.readinessScore)
                            ? Math.max(0, Math.min(100, data.readinessScore))
                            : 0;

                        scoreText.textContent = safeScore + "/100";
                        scoreFill.style.width = safeScore + "%";

                        applyStatus(data.status || "blocked");

                        beginnerExplanation.textContent = data.beginnerExplanation || "No explanation available.";
                        deploymentAdvice.textContent = data.deploymentAdvice || "No advice available.";
                        buildCommand.textContent = data.recommendedBuildCommand || "-";
                        outputFolder.textContent = data.recommendedOutputFolder || "-";

                        renderProblems(data.deploymentProblems || []);
                        renderSuggestions(data.optimizationSuggestions || []);

                        configureWarnings(data.deploymentProblems || []);
                    }

                    function applyStatus(status) {
                        const normalized = String(status).toLowerCase();

                        statusBadge.classList.remove("status-ready", "status-fixes", "status-blocked");

                        if (normalized === "ready") {
                            statusBadge.classList.add("status-ready");
                            statusBadge.textContent = "Ready";
                            return;
                        }

                        if (normalized === "needs_fixes") {
                            statusBadge.classList.add("status-fixes");
                            statusBadge.textContent = "Needs Fixes";
                            return;
                        }

                        statusBadge.classList.add("status-blocked");
                        statusBadge.textContent = "Blocked";
                    }

                    function renderProblems(problems) {
                        deploymentProblems.innerHTML = "";

                        if (!Array.isArray(problems) || problems.length === 0) {
                            deploymentProblems.innerHTML = "<p>No deployment problems were detected by Gemma.</p>";
                            return;
                        }

                        problems.forEach((item) => {
                            const wrapper = document.createElement("div");
                            wrapper.className = "problem";

                            const sev = document.createElement("span");
                            sev.className = "severity " + severityClass(item.severity);
                            sev.textContent = String(item.severity || "medium");

                            const title = document.createElement("strong");
                            title.textContent = item.problem || "Problem not provided.";

                            const fix = document.createElement("div");
                            fix.textContent = "Fix: " + (item.fix || "No fix provided.");

                            wrapper.appendChild(sev);
                            wrapper.appendChild(title);
                            wrapper.appendChild(fix);

                            deploymentProblems.appendChild(wrapper);
                        });
                    }

                    function renderSuggestions(suggestions) {
                        optimizationSuggestions.innerHTML = "";

                        if (!Array.isArray(suggestions) || suggestions.length === 0) {
                            const li = document.createElement("li");
                            li.textContent = "No optimization suggestions were provided.";
                            optimizationSuggestions.appendChild(li);
                            return;
                        }

                        suggestions.forEach((item) => {
                            const li = document.createElement("li");
                            li.textContent = item;
                            optimizationSuggestions.appendChild(li);
                        });
                    }

                    function configureWarnings(problems) {
                        const hasProblems = Array.isArray(problems) && problems.length > 0;
                        const status = String(latestAnalysis?.status || "").toLowerCase();

                        isBlockedByAI = status === "blocked";

                        hasSevereProblems = hasProblems && problems.some((item) => {
                            const sev = String(item?.severity || "").toLowerCase();
                            return sev === "high" || sev === "critical";
                        });

                        warningCard.style.display = "none";
                        warningCard.classList.remove("warning-severe", "warning-non-severe");

                        if (isBlockedByAI) {
                            warningCard.style.display = "block";
                            warningCard.classList.add("warning-severe");
                            warningCard.textContent = "Deployment is blocked by AI review. Resolve required issues before continuing.";
                            continueBtn.disabled = true;
                            fixLaterBtn.disabled = true;
                            return;
                        }

                        if (!hasProblems) {
                            continueBtn.disabled = false;
                            fixLaterBtn.disabled = true;
                            return;
                        }

                        if (hasSevereProblems) {
                            warningCard.classList.add("warning-severe");
                            warningCard.textContent = "Severe deployment issues were detected. You can still deploy, but review fixes carefully.";
                            continueBtn.disabled = false;
                            fixLaterBtn.disabled = true;
                            return;
                        }

                        continueBtn.disabled = false;
                        fixLaterBtn.disabled = false;
                    }

                    function showError(message) {
                        errorBox.textContent = message;
                        errorBox.style.display = "block";
                    }

                    function clearError() {
                        errorBox.textContent = "";
                        errorBox.style.display = "none";
                    }

                    function clearWarning() {
                        warningCard.style.display = "none";
                        warningCard.classList.remove("warning-severe", "warning-non-severe");
                        warningCard.textContent = "";
                    }

                    function setState(next) {
                        stateScanning.classList.remove("active");
                        stateAnalyzing.classList.remove("active");
                        stateReviewReady.classList.remove("active");
                        stateBlocked.classList.remove("active");
                        stateSuccess.classList.remove("active");

                        if (next === "scanning") stateScanning.classList.add("active");
                        if (next === "analyzing") stateAnalyzing.classList.add("active");
                        if (next === "review_ready") stateReviewReady.classList.add("active");
                        if (next === "blocked") stateBlocked.classList.add("active");
                        if (next === "success") stateSuccess.classList.add("active");
                    }

                    function severityClass(level) {
                        const value = String(level || "").toLowerCase();

                        if (value === "high" || value === "critical") return "sev-high";
                        if (value === "low") return "sev-low";
                        return "sev-medium";
                    }

                    function wait(ms) {
                        return new Promise((resolve) => setTimeout(resolve, ms));
                    }

                    function showThinkingTimeline() {
                        thinkingTimeline.classList.remove("collapsed");
                    }

                    function hideThinkingTimeline() {
                        thinkingTimeline.classList.add("collapsed");
                    }

                    function startThinkingTimeline() {
                        stopThinkingTimeline();
                        timelineCurrentIndex = -1;
                        timelineList.innerHTML = "";

                        timelineStages.forEach((text, index) => {
                            const item = document.createElement("li");
                            item.className = "timeline-item";
                            item.innerHTML = '<span class="timeline-icon"></span><span class="timeline-text"></span>';
                            item.querySelector(".timeline-icon").textContent = timelineStageIcons[index];
                            item.querySelector(".timeline-text").textContent = text;
                            timelineList.appendChild(item);
                        });

                        stepTimeline(0);

                        timelineAutoTimer = setInterval(() => {
                            const next = Math.min(timelineCurrentIndex + 1, 4);
                            if (next === timelineCurrentIndex) {
                                return;
                            }
                            stepTimeline(next);
                        }, 650);
                    }

                    function stopThinkingTimeline() {
                        if (timelineAutoTimer) {
                            clearInterval(timelineAutoTimer);
                            timelineAutoTimer = null;
                        }
                    }

                    function completeThinkingTimeline() {
                        stopThinkingTimeline();
                        stepTimeline(5);

                        const finalItem = timelineList.children[5];
                        if (finalItem) {
                            finalItem.classList.add("success");
                        }

                        setTimeout(() => {
                            hideThinkingTimeline();
                        }, 900);
                    }

                    function stepTimeline(index) {
                        timelineCurrentIndex = index;
                        const items = timelineList.querySelectorAll(".timeline-item");

                        items.forEach((item, idx) => {
                            item.classList.remove("current", "complete", "success", "visible");

                            if (idx <= index) {
                                item.classList.add("visible");
                            }

                            if (idx < index) {
                                item.classList.add("complete");
                            }

                            if (idx === index) {
                                item.classList.add("current");
                            }
                        });
                    }
                </script>
            </body>
            </html>
        `);
    } catch (error) {
        console.log(error);
        res.send("Deployment Error");
    }
});

// ======================================
// FINALIZE DEPLOYMENT (AFTER AI REVIEW)
// ======================================

router.post("/deploy/:folderId/confirm", async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                error: "Login required"
            });
        }

        const folderId = req.params.folderId;
        const review = req.body?.review;

        if (!review) {
            return res.status(400).json({
                success: false,
                error: "AI deployment review is required"
            });
        }

        const deployment = await buildDeployment(folderId, req);

        const projectId = folderId;
        const slug = getProjectSlug(projectId);
        deployment.slug = slug;

        await dbService.saveDeployment(slug, deployment);

        const publicUrl = `${BASE_URL}/${slug}`;

        return res.json({
            success: true,
            data: {
                slug,
                publicUrl
            }
        });
    } catch (error) {
        console.log(error);

        return res.status(500).json({
            success: false,
            error: "Deployment Error"
        });
    }
});

async function buildDeployment(folderId, req) {
    const drive = await getDrive(req);

    const response = await drive.files.list({
        q: `'${folderId}' in parents`,
        fields: "files(id, name)"
    });

    const files = response.data.files || [];

    const deployment = {
        folderId,
        public: true,
        accessToken: req.user?.accessToken || null
    };

    files.forEach((file) => {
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

    return deployment;
}

module.exports = router;
