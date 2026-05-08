# DEEHOST: AI Deployment Analyzer - Architecture Diagrams

## System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                         USER INTERFACE                           │
│                     (Web Browser / HTML)                         │
│                                                                   │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐           │
│  │ Login Page   │  │ Folder Select│  │ Deploy Page  │           │
│  └──────────────┘  └──────────────┘  └──────────────┘           │
└──────────────────────────────────────────────────────────────────┘
                           │
                           │ (HTTP Requests)
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│                     EXPRESS.JS BACKEND                          │
│                                                                   │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │ ROUTES                                                   │   │
│  │ ├─ /auth/* (Google OAuth)                               │   │
│  │ ├─ /deploy/* (deployment)                               │   │
│  │ ├─ /api/ai/analyze ✨ (NEW)                             │   │
│  │ ├─ /api/ai/guide/:framework ✨ (NEW)                   │   │
│  │ └─ /api/ai/explain ✨ (NEW)                             │   │
│  └──────────────────────────────────────────────────────────┘   │
│                           │                                      │
│  ┌────────────────────────┴────────────────────────────┐         │
│  │                                                     │         │
│  ▼                                                     ▼         │
│  ┌──────────────────┐                  ┌──────────────────────┐ │
│  │ MIDDLEWARE       │                  │ SERVICES             │ │
│  │ ├─ Auth Check    │                  │ ├─ googleDriveServ  │ │
│  │ ├─ Rate Limiter  │                  │ ├─ aiAnalyzerServ ✨│ │
│  │ └─ Error Handler │                  │ ├─ gemmaService ✨   │ │
│  └──────────────────┘                  │ ├─ frameworkDetect ✨│
│                                        │ ├─ promptTemplates ✨│
│                                        │ └─ deployValidator ✨│
│                                        └──────────────────────┘ │
│                                                 │                │
│                                                 ▼                │
│                                        ┌──────────────────────┐ │
│                                        │ UTILITIES            │ │
│                                        │ ├─ fileParser ✨     │ │
│                                        │ ├─ promptBuilder ✨  │ │
│                                        │ └─ formatter ✨      │ │
│                                        └──────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                           │
                           │ (External APIs)
                ┌──────────┴──────────┐
                │                     │
                ▼                     ▼
        ┌──────────────┐      ┌───────────────────┐
        │  Google OAuth│      │ Gemma 4 API       │
        │  (existing)  │      │ (Google AI Studio)│
        └──────────────┘      │ ✨ BRAIN OF AI    │
                              │                   │
                              │ Models:           │
                              │ - Framework Detect│
                              │ - Issue Analysis  │
                              │ - Recommendations │
                              │ - Explanations    │
                              └───────────────────┘
                    │
        ┌───────────┴──────────┐
        │                      │
        ▼                      ▼
    ┌────────────┐         ┌──────────────┐
    │ Google     │         │ File Storage │
    │ Drive API  │         │ (JSON logs)  │
    │ (existing) │         │ ✨ Analytics │
    └────────────┘         └──────────────┘
```

---

## Data Flow: AI Analysis Process

```
1. USER INITIATES DEPLOYMENT
   ├─ Selects folder from Google Drive
   └─ Clicks "Analyze with AI"
        │
        ▼
2. FETCH PROJECT FILES
   ├─ Call: getDrive(req) → Google Drive API
   ├─ Fetch: All files in folder
   ├─ Extract: package.json, config files, README
   └─ Result: FileData object
        │
        ├─ fileList: ["index.html", "package.json", ...]
        ├─ packageJson: { dependencies: [...] }
        ├─ configFiles: { "vite.config.js": "..." }
        └─ readmeContent: "..."
        │
        ▼
3. FRAMEWORK DETECTION
   ├─ Input: FileData to Gemma 4
   ├─ Prompt: "What framework is this project using?"
   ├─ Gemma analyzes:
   │  ├─ package.json dependencies
   │  ├─ Configuration files
   │  ├─ File structure
   │  └─ Build scripts
   └─ Output: {
      ├─ framework: "React"
      ├─ confidence: 95
      ├─ version: "18.2.0"
      └─ reasoning: "..."
      }
        │
        ▼
4. ISSUE ANALYSIS
   ├─ Input: FileData + Framework info to Gemma 4
   ├─ Prompt: "What deployment issues exist?"
   ├─ Gemma checks:
   │  ├─ Required files present?
   │  ├─ Dependencies valid?
   │  ├─ Build scripts OK?
   │  └─ Security issues?
   └─ Output: {
      ├─ criticalIssues: [...]
      ├─ warnings: [...]
      └─ missingFiles: [...]
      }
        │
        ▼
5. GENERATE RECOMMENDATIONS
   ├─ Input: Issues + Framework to Gemma 4
   ├─ Prompt: "How to fix these issues?"
   └─ Output: [
      ├─ { title: "Add missing build script", steps: [...] }
      ├─ { title: "Update outdated dependency", steps: [...] }
      └─ { title: "Add env configuration", steps: [...] }
      ]
        │
        ▼
6. CALCULATE READINESS SCORE
   ├─ Base: 100 points
   ├─ Deduct for issues: -10 points each
   ├─ Deduct for warnings: -5 points each
   ├─ Deduct for missing critical files: -20 points
   └─ Result: 0-100 score
        │
        ▼
7. GENERATE EXPLANATION
   ├─ Input: FileData + Framework to Gemma 4
   ├─ Prompt: "Explain this project simply"
   └─ Output: "This is a React app that..."
        │
        ▼
8. COMPILE REPORT
   └─ {
      ├─ framework: "React"
      ├─ readinessScore: 87
      ├─ issues: [...]
      ├─ recommendations: [...]
      ├─ explanation: "..."
      └─ timestamp: "2024-05-08T..."
      }
        │
        ▼
9. SEND TO FRONTEND
   ├─ Display framework badge
   ├─ Show readiness score bar
   ├─ List all issues & fixes
   ├─ Show explanation
   └─ Offer deploy or review options
        │
        ▼
10. USER DECISION
    ├─ Option A: Deploy now
    │  └─ Save to deployments.json → Go live
    ├─ Option B: Fix issues first
    │  └─ Show fix instructions → Come back later
    └─ Option C: View detailed report
       └─ Deep dive into issues
```

---

## Service Interaction Diagram

```
┌─────────────────────────────────────────────────────────────┐
│ API ROUTE: POST /api/ai/analyze                            │
└─────────────────────────────────────────────────────────────┘
                           │
                           ▼
        ┌──────────────────────────────────┐
        │ aiAnalyzerService.analyze        │
        │ (Orchestrator)                   │
        └──────────────────────────────────┘
                           │
        ┌──────────────────┼──────────────────┐
        │                  │                  │
        ▼                  ▼                  ▼
    ┌────────────┐   ┌──────────────┐   ┌──────────────┐
    │ Google     │   │ Framework    │   │ Gemma        │
    │ Drive      │   │ Detector     │   │ Service      │
    │ Service    │   │ Service      │   │              │
    │            │   │              │   │ (AI Brain)   │
    │ •Fetch     │   │ •Detect      │   │              │
    │  files     │   │  framework   │   │ •Framework   │
    │ •Get       │   │ •Get version │   │ •Issues      │
    │  content   │   │ •Confidence  │   │ •Recommendations
    │ •Parse     │   │  score       │   │ •Explanations│
    │  metadata  │   │              │   │              │
    └────────────┘   └──────────────┘   └──────────────┘
        │                  │                  │
        │ Returns          │ Returns          │ Returns
        │ FileData         │ FrameworkInfo    │ Analysis
        │                  │                  │
        └──────────────────┼──────────────────┘
                           │
                           ▼
        ┌──────────────────────────────────┐
        │ Compile Final Report             │
        │ • Framework                      │
        │ • Readiness Score                │
        │ • Issues & Fixes                 │
        │ • Explanation                    │
        └──────────────────────────────────┘
                           │
                           ▼
        ┌──────────────────────────────────┐
        │ Return JSON to Frontend          │
        │ (Display in UI)                  │
        └──────────────────────────────────┘
```

---

## Framework Detection Logic

```
INPUT: Project Files
   │
   ├─ Check package.json dependencies
   │  ├─ "react" + "react-dom" → REACT
   │  ├─ "vue" → VUE
   │  ├─ "next" → NEXT.JS
   │  ├─ "express" → NODE.JS
   │  └─ None? → Confidence ↓
   │
   ├─ Check build files
   │  ├─ "vite.config.js" → Modern build
   │  ├─ "webpack.config.js" → Old build
   │  ├─ "next.config.js" → NEXT.JS
   │  └─ None? → Confidence ↓
   │
   ├─ Check structure
   │  ├─ src/components → React likely
   │  ├─ src/views → Vue likely
   │  ├─ pages/ → Next.js likely
   │  └─ No src/ → Static site
   │
   ├─ Check entry point
   │  ├─ index.html exists → Frontend
   │  ├─ server.js exists → Backend
   │  └─ package.main → Node.js
   │
   └─ GEMMA AI Final Analysis
      ├─ Synthesize all clues
      ├─ Determine framework
      ├─ Set confidence (0-100)
      └─ Output result

OUTPUT: {
  framework: "React" | "Vue" | "Next.js" | "Node.js" | "Static",
  confidence: 85,
  version: "18.2.0",
  reasoning: "Found React & React-DOM in package.json..."
}
```

---

## Deployment Readiness Scoring

```
READINESS SCORE CALCULATION
═════════════════════════════

START: 100 points

FRAMEWORK CONFIDENCE:
├─ If confidence < 50%  → -20 points
├─ If confidence < 70%  → -15 points
└─ If confidence < 90%  → -5 points

CRITICAL ISSUES:
├─ Per critical issue   → -10 points
├─ Per warning          → -5 points
└─ Per missing critical file (index.html, package.json) → -20 points

MINIMUM: 0 points
MAXIMUM: 100 points

SCORE INTERPRETATION:
══════════════════════
90-100  🟢 READY TO DEPLOY
        └─ Few/no issues, good confidence

70-89   🟡 MOSTLY READY
        └─ Minor issues, quick fixes needed

50-69   🟠 NEEDS REVIEW
        └─ Several issues, read recommendations

0-49    🔴 NOT READY
        └─ Critical issues, fix before deploy

EXAMPLE CALCULATION:
═══════════════════
  Base: 100
  - Framework confidence 85% (deduct 5) = 95
  - 2 critical issues (deduct 20) = 75
  - 1 warning (deduct 5) = 70
  - No missing files = 70

  FINAL SCORE: 70/100 (🟡 MOSTLY READY)
```

---

## Request/Response Flow for /api/ai/analyze

```
CLIENT REQUEST:
═══════════════
POST /api/ai/analyze
Content-Type: application/json

{
  "folderId": "abc123xyz789",
  "folderName": "My React App"
}


SERVER PROCESSING:
═════════════════

1. Validate auth (user logged in?)
   └─ If not → 401 Unauthorized

2. Fetch files from Google Drive
   └─ Get all files, parse configs

3. Call Gemma API (Framework Detection)
   ├─ Send files list + configs
   └─ Wait for response (~2-3 seconds)

4. Call Gemma API (Issue Analysis)
   ├─ Send framework info + files
   └─ Wait for response (~2 seconds)

5. Call Gemma API (Recommendations)
   ├─ Send issues found
   └─ Wait for response (~1-2 seconds)

6. Call Gemma API (Explanation)
   ├─ Generate beginner explanation
   └─ Wait for response (~1 second)

7. Calculate Readiness Score
   └─ Instant (local math)

8. Compile Report
   └─ Instant (local data assembly)


CLIENT RESPONSE:
═══════════════
HTTP 200 OK
Content-Type: application/json

{
  "success": true,
  "data": {
    "timestamp": "2024-05-08T10:30:00Z",
    "folderId": "abc123xyz789",
    "framework": "React",
    "frameworkConfidence": 95,
    "readinessScore": 87,
    "issues": [
      {
        "issue": "Missing .env file",
        "severity": "warning"
      },
      {
        "issue": "Old React version (16.x)",
        "severity": "warning"
      }
    ],
    "warnings": [
      "No build optimization config found"
    ],
    "missingFiles": [
      ".env.example",
      "vercel.json"
    ],
    "recommendations": [
      {
        "title": "Upgrade React",
        "description": "Update to React 18 for better performance",
        "priority": "high",
        "steps": [
          "npm install react@latest react-dom@latest",
          "Update imports if needed",
          "Test all components"
        ]
      },
      {
        "title": "Add Environment File",
        "description": "Create .env for configuration",
        "priority": "medium",
        "steps": [
          "Create .env.example with all vars",
          "Create .env.local with actual values",
          "Add to .gitignore"
        ]
      }
    ],
    "explanation": "This is a React application built with Vite. It's a modern web app that builds quickly and has good performance. The main app code is in src/ folder. To deploy this, we need to build it first (npm run build) which creates optimized files in dist/ folder, then upload those to your hosting...",
    "fileCount": 42,
    "detectedDeps": [
      "react",
      "react-dom",
      "vite",
      "axios",
      "zustand"
    ]
  }
}
```

---

## Error Handling Flow

```
REQUEST COMES IN
      │
      ▼
┌─────────────────────┐
│ Is user logged in?  │
└─────────────────────┘
      │
      ├─ NO ──→ 401 Unauthorized
      │         └─ { error: "Login required" }
      │
      └─ YES
           │
           ▼
      ┌────────────────────────────┐
      │ Is folderId provided?      │
      └────────────────────────────┘
           │
           ├─ NO ──→ 400 Bad Request
           │         └─ { error: "folderId required" }
           │
           └─ YES
                │
                ▼
           ┌────────────────────────────┐
           │ Can fetch Google Drive?    │
           └────────────────────────────┘
                │
                ├─ ERROR ──→ 500 Server Error
                │            └─ { error: "Failed to fetch files" }
                │
                └─ SUCCESS
                     │
                     ▼
                ┌────────────────────────────┐
                │ Call Gemma API             │
                └────────────────────────────┘
                     │
                     ├─ TIMEOUT ──→ 504 Gateway Timeout
                     │              └─ { error: "Analysis took too long" }
                     │
                     ├─ RATE LIMIT ──→ 429 Too Many Requests
                     │                 └─ { error: "Too many requests" }
                     │
                     ├─ INVALID KEY ──→ 500 Server Error
                     │                  └─ { error: "AI service misconfigured" }
                     │
                     └─ SUCCESS
                          │
                          ▼
                     ┌────────────────────────────┐
                     │ Compile Response           │
                     │ 200 OK + Analysis Data     │
                     └────────────────────────────┘
```

---

## Performance Metrics

```
EXPECTED RESPONSE TIMES
═══════════════════════

Step                        Time        Bottleneck
─────────────────────────────────────────────────────
Fetch from Google Drive     1-2s        Network I/O
Parse files                 0.1s        Local
Framework detection (AI)    2-3s        Gemma API
Issue analysis (AI)         2-3s        Gemma API
Get recommendations (AI)    1-2s        Gemma API
Explanation (AI)            1-2s        Gemma API
Calculate score             0.01s       Local
Compile report              0.1s        Local
─────────────────────────────────────────────────────
TOTAL                       ~8-15s      Gemma API calls

OPTIMIZATION OPPORTUNITIES:
═════════════════════════════

1. CACHING
   ├─ Cache framework detection for same file patterns
   ├─ Cache recommendations for common issues
   └─ TTL: 1 hour

2. PARALLEL AI CALLS
   ├─ Send issue analysis + explanation in parallel
   ├─ Use Promise.all() for concurrent requests
   └─ Potential speedup: 30-40%

3. SMART DEFAULTS
   ├─ For simple projects, skip some analysis
   ├─ Pre-calculate for common frameworks
   └─ Quick response for obvious cases

4. LAZY ANALYSIS
   ├─ Return quick results first
   ├─ Load detailed analysis in background
   └─ Streaming responses to client

RECOMMENDED: START WITH SERIAL
OPTIMIZE LATER: USE CACHING + PARALLEL
```

---

## Security Flow

```
AUTHENTICATION & AUTHORIZATION
═════════════════════════════════

USER LOGIN
    │
    ├─ Google OAuth flow
    ├─ Session established
    └─ req.user populated
         │
         ▼
    API REQUEST with Session
         │
         ▼
    ┌──────────────────────────────┐
    │ Check: req.user exists?      │
    └──────────────────────────────┘
         │
         ├─ NO ──→ REJECT (401)
         │         No analysis
         │
         └─ YES ──→ PROCEED
                    │
                    ▼
         ┌──────────────────────────────┐
         │ Check: Folder ownership?     │
         │ (User can access in Drive)   │
         └──────────────────────────────┘
              │
              ├─ NO ──→ REJECT (403)
              │         Forbidden
              │
              └─ YES ──→ PROCEED
                         │
                         ▼
         ┌──────────────────────────────┐
         │ Rate Limit Check             │
         │ (Max 100 analyses/user/day)  │
         └──────────────────────────────┘
              │
              ├─ EXCEEDED ──→ REJECT (429)
              │               Too many requests
              │
              └─ OK ──→ PROCEED
                       Analyze project
                       Return results


DATA PROTECTION
═════════════════

User files from Drive:
├─ Fetched temporarily
├─ Sent to Gemma API
├─ NOT stored on server
└─ Deleted after analysis

Analysis results:
├─ Stored in memory only
├─ Optional: Log to analytics (anonymized)
└─ NOT shared with third parties

API keys:
├─ Stored in .env (never in code)
├─ NEVER sent to client
├─ Rotated periodically
└─ Use environment variables


VALIDATION
═══════════

File paths:
├─ Sanitized (no directory traversal)
├─ Validated against folder ID
└─ Only fetch within allowed folder

File types:
├─ Only text-based files analyzed
├─ Skip binaries
└─ Max file size: 10MB

Prompts:
├─ User input sanitized
├─ No injection attacks possible
└─ Safe to include in Gemma prompts
```

