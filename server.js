require("dotenv").config();

const express = require("express");
const session = require("express-session");
const passport = require("passport");
const GoogleStrategy = require("passport-google-oauth20").Strategy;

const { google } = require("googleapis");
const fs = require("fs-extra");
const dbService = require("./services/dbService");

const siteRoutes = require("./routes/siteRoutes");
const deployRoutes = require("./routes/deployRoutes");
const aiRoutes = require("./routes/aiRoutes");
const dockerRoutes = require("./routes/dockerRoutes");

const app = express();

// Parse JSON/form bodies for API and deployment confirmation routes.
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Content Security Policy middleware to prevent Chrome DevTools CSP blocking
app.use((req, res, next) => {
    res.setHeader(
        "Content-Security-Policy",
        "default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob: https: http:; connect-src 'self' ws: wss: http: https:;"
    );
    next();
});

// Chrome DevTools probe endpoint to prevent 404 console errors
app.get("/.well-known/appspecific/com.chrome.devtools.json", (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Content-Type", "application/json");
    res.status(200).json({ status: "ok" });
});


// ==============================
// SESSION
// ==============================

app.use(session({
    secret: process.env.SESSION_SECRET || "dev-secret",
    resave: false,
    saveUninitialized: true
}));

// ==============================
// PASSPORT
// ==============================

app.use(passport.initialize());
app.use(passport.session());

passport.serializeUser((user, done) => {
    done(null, user);
});

passport.deserializeUser((user, done) => {
    done(null, user);
});

passport.use(new GoogleStrategy(
{
    clientID: process.env.CLIENT_ID,
    clientSecret: process.env.CLIENT_SECRET,
    callbackURL:
      process.env.NODE_ENV === "production"
        ? "https://deehost.onrender.com/auth/google/callback"
        : "http://localhost:3000/auth/google/callback",
},

    (accessToken, refreshToken, profile, done) => {
        profile.accessToken = accessToken;
        return done(null, profile);
    }
));

// ==============================
// HOME DASHBOARD
// ==============================

app.get("/", async (req, res) => {
    if (!req.user) {
        return res.send(`
            <!doctype html>
            <html lang="en">
            <head>
                <meta charset="utf-8" />
                <meta name="viewport" content="width=device-width, initial-scale=1" />
                <title>DEEHOST - AI Native Hosting</title>
                <style>
                    :root{
                        --bg:#030712;
                        --bg-2:#07111f;
                        --panel:rgba(10,16,30,0.68);
                        --panel-strong:rgba(8,14,24,0.86);
                        --line:rgba(110,231,255,0.18);
                        --line-strong:rgba(110,231,255,0.28);
                        --text:#d8e7ff;
                        --muted:#98aac5;
                        --cyan:#67e8f9;
                        --blue:#38bdf8;
                        --purple:#a78bfa;
                        --green:#34d399;
                        --shadow:0 24px 80px rgba(0,0,0,0.45);
                        --radius:24px;
                        font-family: Inter, "Segoe UI", Roboto, system-ui, -apple-system, sans-serif;
                    }
                    *{box-sizing:border-box}
                    html,body{margin:0;min-height:100%;background:radial-gradient(circle at top left, rgba(167,139,250,0.18), transparent 30%), radial-gradient(circle at top right, rgba(103,232,249,0.16), transparent 28%), linear-gradient(180deg, #02050d 0%, #050b18 38%, #030712 100%);color:var(--text);overflow-x:hidden}
                    body:before{content:"";position:fixed;inset:0;background-image:linear-gradient(rgba(103,232,249,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(103,232,249,0.05) 1px, transparent 1px);background-size:72px 72px;mask-image:linear-gradient(180deg, rgba(0,0,0,0.92), rgba(0,0,0,0.25));pointer-events:none;opacity:.42}
                    body:after{content:"";position:fixed;inset:-20%;background:radial-gradient(circle at 30% 20%, rgba(103,232,249,0.12), transparent 22%), radial-gradient(circle at 70% 18%, rgba(167,139,250,0.12), transparent 20%), radial-gradient(circle at 55% 75%, rgba(52,211,153,0.08), transparent 18%);filter:blur(24px);animation:aurora 14s ease-in-out infinite alternate;pointer-events:none;z-index:-2}
                    @keyframes aurora{from{transform:translate3d(-2%, -1%, 0) scale(1)}to{transform:translate3d(2%, 1%, 0) scale(1.06)}}
                    .page{position:relative;isolation:isolate}
                    .bg-particles{position:fixed;inset:0;pointer-events:none;z-index:-1}
                    .particle{position:absolute;width:4px;height:4px;border-radius:999px;background:rgba(103,232,249,0.85);box-shadow:0 0 16px rgba(103,232,249,0.85);opacity:.7;animation:floatUp linear infinite}
                    @keyframes floatUp{from{transform:translate3d(0,0,0) scale(.8);opacity:0}10%{opacity:.8}to{transform:translate3d(var(--dx), -110vh, 0) scale(1.2);opacity:0}}
                    .container{width:min(1200px, calc(100% - 40px));margin:0 auto}
                    .navbar{position:sticky;top:0;z-index:20;backdrop-filter:blur(18px);background:rgba(3,7,18,0.52);border-bottom:1px solid rgba(103,232,249,0.08)}
                    .nav-inner{display:flex;align-items:center;justify-content:space-between;gap:18px;padding:18px 0}
                    .brand{display:flex;align-items:center;gap:14px;text-decoration:none;color:var(--text)}
                    .brand-mark{width:44px;height:44px;border-radius:14px;background:linear-gradient(135deg, rgba(103,232,249,0.22), rgba(167,139,250,0.22));border:1px solid rgba(103,232,249,0.24);display:grid;place-items:center;box-shadow:0 0 32px rgba(103,232,249,0.16), inset 0 0 24px rgba(255,255,255,0.04);animation:logoPulse 3.2s ease-in-out infinite}
                    @keyframes logoPulse{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-2px) scale(1.03)}}
                    .brand-mark span{font-size:1.15rem;font-weight:900;letter-spacing:.08em}
                    .brand-copy{display:flex;flex-direction:column;line-height:1.1}
                    .brand-copy strong{font-size:1rem;letter-spacing:.24em}
                    .brand-copy span{font-size:.76rem;color:var(--muted);letter-spacing:.12em;text-transform:uppercase}
                    .nav-links{display:flex;align-items:center;gap:22px;flex-wrap:wrap}
                    .nav-links a{color:var(--muted);text-decoration:none;font-size:.92rem;position:relative;transition:color .18s ease, transform .18s ease}
                    .nav-links a:after{content:"";position:absolute;left:0;bottom:-6px;width:100%;height:1px;background:linear-gradient(90deg, transparent, var(--cyan), transparent);transform:scaleX(0);transform-origin:center;transition:transform .22s ease}
                    .nav-links a:hover{color:var(--text);transform:translateY(-1px)}
                    .nav-links a:hover:after{transform:scaleX(1)}
                    .nav-cta{display:flex;align-items:center;gap:12px}
                    .btn{display:inline-flex;align-items:center;justify-content:center;gap:10px;border:none;border-radius:999px;padding:13px 18px;font-weight:700;text-decoration:none;cursor:pointer;transition:transform .18s ease, box-shadow .18s ease, border-color .18s ease, background .18s ease;position:relative;overflow:hidden}
                    .btn:before{content:"";position:absolute;inset:0;background:linear-gradient(120deg, transparent, rgba(255,255,255,0.16), transparent);transform:translateX(-140%);transition:transform .65s ease}
                    .btn:hover:before{transform:translateX(140%)}
                    .btn:hover{transform:translateY(-2px)}
                    .btn-primary{background:linear-gradient(135deg, rgba(103,232,249,0.96), rgba(167,139,250,0.9));color:#03101a;box-shadow:0 0 0 1px rgba(103,232,249,0.18), 0 18px 44px rgba(103,232,249,0.16)}
                    .btn-secondary{background:rgba(255,255,255,0.03);color:var(--text);border:1px solid rgba(103,232,249,0.18);box-shadow:0 0 0 1px rgba(255,255,255,0.02), inset 0 1px 0 rgba(255,255,255,0.04)}
                    .hero{padding:56px 0 30px;position:relative}
                    .hero-grid{display:grid;grid-template-columns:1.15fr .85fr;gap:28px;align-items:center}
                    .hero-copy{position:relative;z-index:1}
                    .eyebrow{display:inline-flex;align-items:center;gap:10px;padding:9px 14px;border-radius:999px;background:rgba(255,255,255,0.03);border:1px solid rgba(103,232,249,0.14);color:var(--cyan);font-size:.78rem;letter-spacing:.16em;text-transform:uppercase;box-shadow:0 0 28px rgba(103,232,249,0.08)}
                    .eyebrow .dot{width:8px;height:8px;border-radius:999px;background:var(--green);box-shadow:0 0 18px rgba(52,211,153,0.8);animation:pulseDot 1.6s ease-in-out infinite}
                    @keyframes pulseDot{0%,100%{transform:scale(1)}50%{transform:scale(1.2)}}
                    h1{margin:18px 0 18px;font-size:clamp(3rem, 7vw, 5.6rem);line-height:.95;letter-spacing:-.05em}
                    .gradient-text{background:linear-gradient(90deg, #e8f4ff 0%, #67e8f9 35%, #a78bfa 68%, #f0abfc 100%);-webkit-background-clip:text;background-clip:text;color:transparent;text-shadow:0 0 40px rgba(103,232,249,0.12);animation:gradientFlow 8s ease-in-out infinite;background-size:200% 100%}
                    @keyframes gradientFlow{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
                    .hero p{margin:0 0 28px;max-width:680px;color:var(--muted);font-size:1.08rem;line-height:1.7}
                    .hero-actions{display:flex;gap:14px;flex-wrap:wrap}
                    .hero-panel{position:relative;padding:24px;border-radius:28px;background:linear-gradient(180deg, rgba(11,18,32,0.74), rgba(7,12,22,0.92));border:1px solid rgba(103,232,249,0.14);box-shadow:var(--shadow), inset 0 1px 0 rgba(255,255,255,0.04);overflow:hidden}
                    .hero-panel:before{content:"";position:absolute;inset:-1px;background:linear-gradient(135deg, rgba(103,232,249,0.24), rgba(167,139,250,0.18), transparent 70%);mask:linear-gradient(#000, #000) content-box, linear-gradient(#000, #000);-webkit-mask-composite:xor;mask-composite:exclude;padding:1px;pointer-events:none;opacity:.7}
                    .hero-art{height:100%;min-height:420px;display:flex;flex-direction:column;justify-content:space-between;gap:18px}
                    .big-logo{display:grid;place-items:center;align-content:center;min-height:220px;border-radius:24px;background:radial-gradient(circle at 50% 30%, rgba(103,232,249,0.18), transparent 46%), radial-gradient(circle at 50% 70%, rgba(167,139,250,0.14), transparent 40%), rgba(255,255,255,0.03);border:1px solid rgba(103,232,249,0.14);box-shadow:inset 0 0 40px rgba(255,255,255,0.03), 0 20px 60px rgba(0,0,0,0.22);position:relative;overflow:hidden}
                    .big-logo:after{content:"";position:absolute;inset:-20%;background:linear-gradient(120deg, transparent 30%, rgba(255,255,255,0.09), transparent 60%);transform:translateX(-50%) rotate(15deg);animation:sweep 5.5s linear infinite}
                    @keyframes sweep{from{transform:translateX(-55%) rotate(15deg)}to{transform:translateX(55%) rotate(15deg)}}
                    .big-logo .glyph{font-size:clamp(4rem, 10vw, 7rem);font-weight:900;letter-spacing:.08em;background:linear-gradient(135deg, #67e8f9, #a78bfa 55%, #ffffff);-webkit-background-clip:text;background-clip:text;color:transparent;text-shadow:0 0 26px rgba(103,232,249,0.18)}
                    .hero-metrics{display:grid;grid-template-columns:repeat(2,1fr);gap:12px}
                    .metric{padding:14px 16px;border-radius:18px;background:rgba(255,255,255,0.03);border:1px solid rgba(103,232,249,0.12);backdrop-filter:blur(8px)}
                    .metric span{display:block;font-size:.76rem;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);margin-bottom:7px}
                    .metric strong{font-size:1.02rem}
                    .status-strip{margin-top:22px;padding:14px 16px;border-radius:20px;background:linear-gradient(90deg, rgba(103,232,249,0.08), rgba(167,139,250,0.08));border:1px solid rgba(103,232,249,0.14);overflow:hidden;position:relative}
                    .status-strip:before{content:"";position:absolute;inset:0;background:linear-gradient(90deg, transparent, rgba(255,255,255,0.15), transparent);transform:translateX(-120%);animation:stripRun 4.8s linear infinite}
                    @keyframes stripRun{to{transform:translateX(120%)}}
                    .status-items{display:flex;gap:16px;flex-wrap:wrap;position:relative;z-index:1}
                    .status-item{display:inline-flex;align-items:center;gap:8px;color:#ebfaff;font-size:.88rem}
                    .status-item .check{width:18px;height:18px;border-radius:999px;background:rgba(52,211,153,0.16);border:1px solid rgba(52,211,153,0.24);display:grid;place-items:center;color:#34d399;font-size:.72rem;box-shadow:0 0 18px rgba(52,211,153,0.14)}
                    .section{padding:30px 0}
                    .section-head{display:flex;align-items:end;justify-content:space-between;gap:18px;margin-bottom:18px}
                    .section-head h2{margin:0;font-size:clamp(1.55rem, 3vw, 2.4rem);letter-spacing:-.03em}
                    .section-head p{margin:0;color:var(--muted);max-width:720px;line-height:1.6}
                    .workflow{display:grid;grid-template-columns:repeat(5,1fr);gap:14px}
                    .workflow-step{position:relative;padding:18px;border-radius:22px;background:rgba(255,255,255,0.03);border:1px solid rgba(103,232,249,0.12);box-shadow:inset 0 1px 0 rgba(255,255,255,0.03);transition:transform .18s ease, box-shadow .18s ease, border-color .18s ease}
                    .workflow-step:hover{transform:translateY(-4px);border-color:rgba(103,232,249,0.24);box-shadow:0 18px 46px rgba(0,0,0,0.24), 0 0 0 1px rgba(103,232,249,0.08)}
                    .workflow-step:not(:last-child):after{content:"";position:absolute;right:-10px;top:50%;width:20px;height:1px;background:linear-gradient(90deg, rgba(103,232,249,0.35), rgba(167,139,250,0.35));box-shadow:0 0 18px rgba(103,232,249,0.22)}
                    .workflow-icon{width:42px;height:42px;border-radius:14px;display:grid;place-items:center;background:linear-gradient(135deg, rgba(103,232,249,0.18), rgba(167,139,250,0.14));border:1px solid rgba(103,232,249,0.16);margin-bottom:12px;box-shadow:0 0 24px rgba(103,232,249,0.08)}
                    .workflow-step strong{display:block;margin-bottom:7px}
                    .workflow-step p{margin:0;color:var(--muted);font-size:.88rem;line-height:1.5}
                    .cards{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}
                    .feature-card{padding:20px;border-radius:22px;background:linear-gradient(180deg, rgba(255,255,255,0.04), rgba(255,255,255,0.02));border:1px solid rgba(103,232,249,0.12);transition:transform .18s ease, box-shadow .18s ease, border-color .18s ease;position:relative;overflow:hidden}
                    .feature-card:before{content:"";position:absolute;inset:-1px;background:linear-gradient(135deg, rgba(103,232,249,0.12), rgba(167,139,250,0.08), transparent 68%);opacity:0;transition:opacity .18s ease}
                    .feature-card:hover{transform:translateY(-5px);border-color:rgba(103,232,249,0.24);box-shadow:0 22px 54px rgba(0,0,0,0.24)}
                    .feature-card:hover:before{opacity:1}
                    .feature-card h3{margin:0 0 10px;font-size:1.04rem}
                    .feature-card p{margin:0;color:var(--muted);line-height:1.6;font-size:.93rem}
                    .feature-badge{display:inline-flex;align-items:center;gap:8px;padding:6px 10px;border-radius:999px;background:rgba(103,232,249,0.08);border:1px solid rgba(103,232,249,0.12);font-size:.75rem;color:var(--cyan);margin-bottom:14px}
                    .terminal{border-radius:26px;background:linear-gradient(180deg, rgba(7,10,18,0.94), rgba(8,14,24,0.82));border:1px solid rgba(103,232,249,0.14);box-shadow:var(--shadow);overflow:hidden}
                    .terminal-top{display:flex;align-items:center;gap:8px;padding:14px 16px;border-bottom:1px solid rgba(255,255,255,0.05);background:rgba(255,255,255,0.02)}
                    .term-dot{width:10px;height:10px;border-radius:999px;background:rgba(255,255,255,0.18)}
                    .term-dot.red{background:#fb7185}.term-dot.yellow{background:#fbbf24}.term-dot.green{background:#34d399}
                    .terminal-body{padding:18px 18px 22px;font-family:Consolas, Monaco, monospace;min-height:250px;display:flex;flex-direction:column;gap:8px}
                    .terminal-line{color:#b7f8ff;white-space:pre-wrap;line-height:1.65}
                    .terminal-line.dim{color:#7da0b8}
                    .terminal-caret{display:inline-block;width:10px;height:18px;vertical-align:-3px;background:rgba(103,232,249,0.88);box-shadow:0 0 18px rgba(103,232,249,0.56);animation:blink 1s steps(1,end) infinite}
                    @keyframes blink{50%{opacity:0}}
                    .typing-dots{display:inline-flex;gap:5px;align-items:center}
                    .typing-dots span{width:7px;height:7px;border-radius:999px;background:#67e8f9;animation:bounce 1.2s infinite ease-in-out}
                    .typing-dots span:nth-child(2){animation-delay:.12s}.typing-dots span:nth-child(3){animation-delay:.24s}
                    @keyframes bounce{0%,80%,100%{transform:translateY(0);opacity:.45}40%{transform:translateY(-4px);opacity:1}}
                    .stats{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}
                    .stat{padding:18px;border-radius:22px;background:rgba(255,255,255,0.03);border:1px solid rgba(103,232,249,0.12);text-align:left;transition:transform .18s ease, border-color .18s ease}
                    .stat:hover{transform:translateY(-4px);border-color:rgba(103,232,249,0.24)}
                    .stat strong{display:block;font-size:2.1rem;line-height:1;margin-bottom:6px;background:linear-gradient(90deg, #e8f4ff, #67e8f9);-webkit-background-clip:text;background-clip:text;color:transparent}
                    .stat span{font-size:.84rem;color:var(--muted);text-transform:uppercase;letter-spacing:.14em}
                    .footer{padding:30px 0 44px;color:var(--muted);font-size:.92rem;text-align:center}
                    .reveal{opacity:0;transform:translateY(16px);animation:reveal .8s ease forwards}
                    .reveal.d2{animation-delay:.08s}.reveal.d3{animation-delay:.16s}.reveal.d4{animation-delay:.24s}.reveal.d5{animation-delay:.32s}
                    @keyframes reveal{to{opacity:1;transform:translateY(0)}}
                    @media (max-width: 980px){
                        .hero-grid,.workflow,.cards,.stats{grid-template-columns:1fr}
                        .nav-inner{flex-wrap:wrap}
                        .nav-links{gap:14px}
                        .hero{padding-top:32px}
                        .section-head{align-items:start;flex-direction:column}
                        .workflow-step:not(:last-child):after{display:none}
                    }
                    @media (max-width: 640px){
                        .container{width:min(100% - 24px, 1200px)}
                        .hero-actions,.nav-cta{width:100%}
                        .hero-actions .btn,.nav-cta .btn{width:100%}
                        .hero-panel{padding:18px}
                        .status-items{gap:10px}
                        .hero-metrics{grid-template-columns:1fr}
                    }
                </style>
            </head>
            <body>
                <div class="page">
                    <div class="bg-particles" id="bgParticles"></div>

                    <header class="navbar">
                        <div class="container nav-inner">
                            <a class="brand" href="/">
                                <div class="brand-mark"><span>G</span></div>
                                <div class="brand-copy">
                                    <strong>DEEHOST</strong>
                                    <span>AI-native deployment infrastructure</span>
                                </div>
                            </a>
                            <nav class="nav-links" aria-label="Primary">
                                <a href="#features">Features</a>
                                <a href="#workflow">AI Workflow</a>
                                <a href="#docs">Docs</a>
                                <a href="#deployments">Deployments</a>
                            </nav>
                            <div class="nav-cta">
                                <a class="btn btn-secondary" href="#workflow">Watch AI Workflow</a>
                                <a class="btn btn-primary" href="/auth/google">Login with Google</a>
                            </div>
                        </div>
                    </header>

                    <main>
                        <section class="hero">
                            <div class="container hero-grid">
                                <div class="hero-copy">
                                    <div class="eyebrow reveal"><span class="dot"></span> AI-native hosting powered by Gemma</div>
                                    <h1 class="reveal d2"><span class="gradient-text">Deploy Websites With AI Intelligence</span></h1>
                                    <p class="reveal d3">DEEHOST uses Gemma AI to analyze, validate, and optimize deployments before publishing. Ship with confidence using a futuristic hosting workflow built for modern teams.</p>
                                    <div class="hero-actions reveal d4">
                                        <a class="btn btn-primary" href="/auth/google">Login with Google</a>
                                        <a class="btn btn-secondary" href="#workflow">Watch AI Workflow</a>
                                    </div>

                                    <div class="status-strip reveal d5">
                                        <div class="status-items">
                                            <div class="status-item"><span class="check">✓</span> Gemma AI Online</div>
                                            <div class="status-item"><span class="check">✓</span> Deployment Engine Active</div>
                                            <div class="status-item"><span class="check">✓</span> Google Drive Connected</div>
                                            <div class="status-item"><span class="check">✓</span> AI Review Enabled</div>
                                        </div>
                                    </div>
                                </div>

                                <div class="hero-panel reveal d2">
                                    <div class="hero-art">
                                        <div class="big-logo">
                                            <div class="glyph">DEEHOST</div>
                                        </div>
                                        <div class="hero-metrics">
                                            <div class="metric"><span>AI Gate</span><strong>Pre-deploy validation</strong></div>
                                            <div class="metric"><span>Gemma Status</span><strong>Live intelligence layer</strong></div>
                                            <div class="metric"><span>Drive Sync</span><strong>Connected workspace</strong></div>
                                            <div class="metric"><span>Output</span><strong>One-click publishing</strong></div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </section>

                        <section id="workflow" class="section">
                            <div class="container">
                                <div class="section-head reveal">
                                    <div>
                                        <h2>AI Workflow</h2>
                                        <p>Connect Drive, let Gemma inspect the project, then validate readiness before deployment goes live.</p>
                                    </div>
                                </div>
                                <div class="workflow">
                                    <div class="workflow-step reveal"><div class="workflow-icon">01</div><strong>Connect Drive</strong><p>Authenticate and sync your workspace files.</p></div>
                                    <div class="workflow-step reveal d2"><div class="workflow-icon">02</div><strong>AI scans project</strong><p>DEEHOST discovers structure, files, and framework clues.</p></div>
                                    <div class="workflow-step reveal d3"><div class="workflow-icon">03</div><strong>Gemma analyzes deployment</strong><p>Gemma checks build paths, readiness, and optimization signals.</p></div>
                                    <div class="workflow-step reveal d4"><div class="workflow-icon">04</div><strong>DEEHOST validates readiness</strong><p>Scoring and deployment gates confirm launch eligibility.</p></div>
                                    <div class="workflow-step reveal d5"><div class="workflow-icon">05</div><strong>Deploy live instantly</strong><p>Publish only after intelligence-backed approval.</p></div>
                                </div>
                            </div>
                        </section>

                        <section id="features" class="section">
                            <div class="container">
                                <div class="section-head reveal">
                                    <div>
                                        <h2>Gemma AI Features</h2>
                                        <p>Everything the homepage promises is backed by a lightweight AI ops layer designed for clarity, speed, and confidence.</p>
                                    </div>
                                </div>
                                <div class="cards">
                                    <article class="feature-card reveal"><div class="feature-badge">AI Core</div><h3>AI Deployment Analyzer</h3><p>Inspects your app before publish and surfaces actionable deployment intelligence.</p></article>
                                    <article class="feature-card reveal d2"><div class="feature-badge">Vision</div><h3>Framework Detection</h3><p>Detects the runtime, build system, and expected output pattern automatically.</p></article>
                                    <article class="feature-card reveal d3"><div class="feature-badge">Signal</div><h3>Readiness Scoring</h3><p>Generates a readiness score that helps you ship confidently with AI gating.</p></article>
                                    <article class="feature-card reveal d4"><div class="feature-badge">Ops</div><h3>Deployment Intelligence</h3><p>Unifies risk, status, and next steps into a single premium console.</p></article>
                                    <article class="feature-card reveal d5"><div class="feature-badge">Explain</div><h3>Beginner Explanations</h3><p>Transforms technical findings into clear guidance for every skill level.</p></article>
                                    <article class="feature-card reveal d2"><div class="feature-badge">Optimize</div><h3>Optimization Suggestions</h3><p>Recommends small improvements that raise deployment confidence and quality.</p></article>
                                </div>
                            </div>
                        </section>

                        <section class="section">
                            <div class="container">
                                <div class="section-head reveal">
                                    <div>
                                        <h2>Live Terminal Preview</h2>
                                        <p>A cinematic preview of the Gemma deployment review loop, animated with a typing effect.</p>
                                    </div>
                                </div>
                                <div class="terminal reveal">
                                    <div class="terminal-top">
                                        <span class="term-dot red"></span>
                                        <span class="term-dot yellow"></span>
                                        <span class="term-dot green"></span>
                                        <span style="margin-left:10px;color:var(--muted);font-size:.9rem">Gemma intelligence console</span>
                                    </div>
                                    <div class="terminal-body">
                                        <div class="terminal-line" id="terminalLine1"></div>
                                        <div class="terminal-line" id="terminalLine2"></div>
                                        <div class="terminal-line" id="terminalLine3"></div>
                                        <div class="terminal-line" id="terminalLine4"></div>
                                        <div class="terminal-line" id="terminalLine5"></div>
                                        <div class="terminal-line dim"><span class="typing-dots"><span></span><span></span><span></span></span> waiting for deployment review</div>
                                    </div>
                                </div>
                            </div>
                        </section>

                        <section id="deployments" class="section">
                            <div class="container">
                                <div class="section-head reveal">
                                    <div>
                                        <h2>AI Stats</h2>
                                        <p>Animated platform metrics that reinforce the feeling of an active AI hosting system.</p>
                                    </div>
                                </div>
                                <div class="stats">
                                    <div class="stat reveal"><strong data-count="1280">0</strong><span>Projects analyzed</span></div>
                                    <div class="stat reveal d2"><strong data-count="864">0</strong><span>Deployments completed</span></div>
                                    <div class="stat reveal d3"><strong data-count="2140">0</strong><span>AI reviews generated</span></div>
                                    <div class="stat reveal d4"><strong data-count="39">0</strong><span>Frameworks detected</span></div>
                                </div>
                            </div>
                        </section>
                    </main>

                    <footer id="docs" class="footer">
                        Powered by Gemma AI + Google Drive Infrastructure
                    </footer>
                </div>

                <script>
                    (function(){
                        var particleRoot = document.getElementById('bgParticles');
                        var particleCount = 28;
                        for (var i = 0; i < particleCount; i++) {
                            var particle = document.createElement('span');
                            particle.className = 'particle';
                            particle.style.left = Math.random() * 100 + 'vw';
                            particle.style.top = (Math.random() * 100) + 'vh';
                            particle.style.setProperty('--dx', ((Math.random() * 2 - 1) * 120) + 'px');
                            particle.style.animationDuration = (7 + Math.random() * 10) + 's';
                            particle.style.animationDelay = (-Math.random() * 10) + 's';
                            particle.style.opacity = (0.35 + Math.random() * 0.5).toFixed(2);
                            particleRoot.appendChild(particle);
                        }

                        var lines = [
                            '> scanning project...',
                            '> detecting framework...',
                            '> running gemma analysis...',
                            '> readiness score: 92/100',
                            '> deployment ready'
                        ];
                        var lineNodes = [
                            document.getElementById('terminalLine1'),
                            document.getElementById('terminalLine2'),
                            document.getElementById('terminalLine3'),
                            document.getElementById('terminalLine4'),
                            document.getElementById('terminalLine5')
                        ];

                        function typeLine(node, text, delay, done){
                            setTimeout(function(){
                                var index = 0;
                                node.textContent = '';
                                (function tick(){
                                    node.textContent = text.slice(0, index) + (index < text.length ? '▌' : '');
                                    index += 1;
                                    if (index <= text.length) {
                                        setTimeout(tick, 28 + Math.random() * 30);
                                    } else {
                                        node.textContent = text;
                                        if (done) done();
                                    }
                                })();
                            }, delay);
                        }

                        for (var j = 0; j < lines.length; j++) {
                            typeLine(lineNodes[j], lines[j], j * 950);
                        }

                        function animateCounters(){
                            var counters = document.querySelectorAll('[data-count]');
                            counters.forEach(function(counter){
                                var target = parseInt(counter.getAttribute('data-count'), 10) || 0;
                                var start = 0;
                                var duration = 1400 + Math.random() * 700;
                                var started = performance.now();
                                function step(now){
                                    var progress = Math.min(1, (now - started) / duration);
                                    var value = Math.floor(target * (0.15 + progress * 0.85));
                                    counter.textContent = value.toLocaleString();
                                    if (progress < 1) requestAnimationFrame(step);
                                    else counter.textContent = target.toLocaleString();
                                }
                                requestAnimationFrame(step);
                            });
                        }

                        var countersRun = false;
                        var observer = new IntersectionObserver(function(entries){
                            entries.forEach(function(entry){
                                if (entry.isIntersecting && !countersRun) {
                                    countersRun = true;
                                    animateCounters();
                                }
                            });
                        }, { threshold: 0.35 });
                        var statsSection = document.getElementById('deployments');
                        if (statsSection) observer.observe(statsSection);
                    })();
                </script>
            </html>
        `);
    }

    try {
        const oauth2Client = new google.auth.OAuth2();

        oauth2Client.setCredentials({
            access_token: req.user.accessToken
        });

        const drive = google.drive({
            version: "v3",
            auth: oauth2Client
        });

        // Find DEEHOST_PROJECTS (excluding trashed/deleted folders)
        const folderResponse = await drive.files.list({
            q: "name='DEEHOST_PROJECTS' and mimeType='application/vnd.google-apps.folder' and trashed=false",
            fields: "files(id, name)"
        });

        const mainFolder = folderResponse.data.files[0];

        if (!mainFolder) {
            return res.send("DEEHOST_PROJECTS folder not found");
        }

        // Get all project folders (excluding trashed/deleted folders)
        const projectsResponse = await drive.files.list({
            q: `'${mainFolder.id}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`,
            fields: "files(id, name)"
        });

        // Deduplicate unique project folders by ID
        const seenIds = new Set();
        const projects = (projectsResponse.data.files || []).filter(f => {
            if (seenIds.has(f.id)) return false;
            seenIds.add(f.id);
            return true;
        });

        let deployments = await dbService.getAllDeployments();
        if (Object.keys(deployments).length === 0 && await fs.pathExists("./deployments.json")) {
            try {
                const content = await fs.readFile("./deployments.json", "utf8");
                if (content.trim()) {
                    deployments = JSON.parse(content);
                }
            } catch (e) {
                deployments = {};
            }
        }

        const projectsData = [];

        for (const project of projects) {
            // attach simple config if present
            const configResponse = await drive.files.list({
                q: `'${project.id}' in parents and name='deehost.json'`,
                fields: "files(id, name)"
            });

            const configFile = configResponse.data.files[0];

            let config = {
                name: project.name,
                version: "1.0.0",
                description: "No description",
                public: true
            };

            if (configFile) {
                try {
                    const configContent = await drive.files.get({
                        fileId: configFile.id,
                        alt: "media"
                    }, { responseType: "text" });
                    config = JSON.parse(configContent.data);
                } catch (e) {
                    // ignore parse errors and keep defaults
                }
            }

            const slug = `project-${project.id}`;
            const existingDep = deployments[slug] || Object.values(deployments).find(d => d.folderId === project.id);

            projectsData.push({
                id: project.id,
                name: project.name,
                config,
                isDeployed: Boolean(existingDep),
                slug: existingDep ? existingDep.slug : slug,
                source: "gdrive"
            });
        }

        // Include Docker, Docker Compose, and GitHub deployments in dashboard cards
        for (const slug in deployments) {
            const dep = deployments[slug];
            if (!dep) continue;

            const isDocker = dep.source === "docker" || dep.source === "docker-compose";
            const isGithub = dep.source === "github";

            if (isDocker || isGithub) {
                const repoName = dep.repoUrl ? dep.repoUrl.split("/").pop().replace(/\.git$/, "") : slug;
                const displayName = dep.containerName
                    ? dep.containerName.replace(/^deehost-cmp-|^deehost-ctn-/, "")
                    : repoName;

                projectsData.push({
                    id: slug,
                    name: displayName,
                    config: {
                        name: displayName,
                        description: isDocker
                            ? `${dep.source === 'docker-compose' ? 'Docker Compose Service' : 'Docker Container'} (Port ${dep.hostPort})`
                            : `GitHub Repo (${dep.branch || "main"})`
                    },
                    isDeployed: true,
                    slug: dep.slug || slug,
                    source: dep.source || "docker",
                    hostPort: dep.hostPort,
                    containerStatus: dep.containerStatus || "running"
                });
            }
        }

        res.send(`<!doctype html>
            <html>
            <head>
                <meta charset="utf-8" />
                <meta name="viewport" content="width=device-width,initial-scale=1" />
                <title>DEEHOST — AI Control Center</title>
                <style>
                    :root{
                        --bg:#041021;
                        --panel: rgba(12,20,30,0.76);
                        --glass: rgba(255,255,255,0.04);
                        --accent:#4fd1c5;
                        --muted:#9fb6c9;
                        --good: #2cb67d;
                        --warn: #f5b301;
                        --bad: #ef4444;
                        --glass-border: rgba(79,209,197,0.08);
                        font-family: Inter, "Segoe UI", Roboto, system-ui, -apple-system, sans-serif;
                    }
                    html,body{height:100%;margin:0;background:linear-gradient(180deg,#02101a 0%, #051526 100%);color:#dff5ff}
                    .wrap{max-width:1200px;margin:28px auto;padding:20px}
                    header{display:flex;align-items:center;gap:18px;justify-content:space-between}
                    .brand{display:flex;align-items:center;gap:12px}
                    .logo{width:46px;height:46px;border-radius:10px;background:linear-gradient(135deg,#05313b,#05414a);display:flex;align-items:center;justify-content:center;box-shadow:0 6px 24px rgba(79,209,197,0.06);border:1px solid rgba(255,255,255,0.03)}
                    .brand h1{margin:0;font-size:1.15rem;letter-spacing:0.4px}
                    .user{display:flex;align-items:center;gap:12px;justify-content:flex-end;min-width:0}
                    .user-copy{display:flex;flex-direction:column;align-items:flex-end;line-height:1.1;min-width:0}
                    .user-copy .name{font-weight:700;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
                    .avatar{width:44px;height:44px;border-radius:10px;overflow:hidden;border:1px solid rgba(255,255,255,0.06);flex:0 0 auto}

                    .top-grid{display:grid;grid-template-columns:1fr 340px;gap:18px;margin-top:18px}

                    .panel{background:var(--panel);border-radius:14px;padding:16px;border:1px solid var(--glass-border)}

                    .insights{display:flex;gap:12px;align-items:center}
                    .insight{flex:1;padding:12px;border-radius:10px;background:linear-gradient(180deg, rgba(255,255,255,0.02), rgba(255,255,255,0.01));border:1px solid rgba(255,255,255,0.02);display:flex;flex-direction:column}
                    .insight h3{margin:0;font-size:0.84rem;color:var(--muted)}
                    .insight .value{font-size:1.6rem;font-weight:700;color:var(--text)}

                    .controls{display:flex;gap:10px;align-items:center}
                    .btn{padding:10px 14px;border-radius:10px;border:0;font-weight:700;cursor:pointer}
                    .btn-ghost{background:transparent;color:var(--accent);border:1px solid rgba(79,209,197,0.12)}
                    .btn-primary{background:var(--accent);color:#042620}

                    .projects{margin-top:18px;display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px}

                    .card{padding:14px;border-radius:12px;background:linear-gradient(180deg, rgba(255,255,255,0.02), transparent);border:1px solid rgba(255,255,255,0.03);transition:transform .16s ease,box-shadow .16s ease}
                    .card:hover{transform:translateY(-6px);box-shadow:0 12px 30px rgba(12,30,40,0.35)}
                    .card h4{margin:0 0 6px;font-size:1rem}
                    .meta-row{display:flex;gap:8px;align-items:center;font-size:0.86rem;color:var(--muted)}

                    .status-badge{padding:6px 8px;border-radius:999px;font-weight:800;font-size:0.78rem}
                    .glow-good{box-shadow:0 6px 18px rgba(44,182,125,0.12);border:1px solid rgba(44,182,125,0.18)}
                    .glow-warn{box-shadow:0 6px 18px rgba(245,179,1,0.12);border:1px solid rgba(245,179,1,0.18)}
                    .glow-bad{box-shadow:0 6px 18px rgba(239,68,68,0.12);border:1px solid rgba(239,68,68,0.18)}

                    .readiness{height:10px;border-radius:999px;background:rgba(255,255,255,0.06);overflow:hidden;margin-top:8px}
                    .readiness .fill{height:100%;width:0;background:linear-gradient(90deg,#38bdf8,#4fd1c5);transition:width .4s ease}

                    .card-actions{display:flex;gap:8px;margin-top:12px}
                    .small{font-size:0.84rem;color:var(--muted)}

                    .analysis-overlay{
                        position:fixed;
                        inset:0;
                        z-index:70;
                        display:none;
                        align-items:center;
                        justify-content:center;
                        background:rgba(2,8,18,0.72);
                        backdrop-filter:blur(16px);
                        padding:18px;
                    }

                    .analysis-overlay.open{display:flex}

                    .analysis-shell{
                        width:min(1120px, 100%);
                        height:min(88vh, 920px);
                        display:grid;
                        grid-template-columns:1.08fr .92fr;
                        gap:16px;
                        border-radius:28px;
                        border:1px solid rgba(79,209,197,0.18);
                        background:linear-gradient(180deg, rgba(10,16,26,0.96), rgba(6,10,18,0.94));
                        box-shadow:0 32px 100px rgba(0,0,0,0.55);
                        overflow:hidden;
                        position:relative;
                    }

                    .analysis-shell::before{
                        content:'';
                        position:absolute;
                        inset:0;
                        background:
                            radial-gradient(circle at top left, rgba(79,209,197,0.15), transparent 30%),
                            radial-gradient(circle at bottom right, rgba(168,85,247,0.12), transparent 28%);
                        pointer-events:none;
                    }

                    .analysis-panel,
                    .summary-panel{
                        position:relative;
                        z-index:1;
                        display:flex;
                        flex-direction:column;
                        min-width:0;
                    }

                    .analysis-panel{border-right:1px solid rgba(255,255,255,0.06)}

                    .analysis-header,
                    .summary-header{
                        display:flex;
                        justify-content:space-between;
                        align-items:flex-start;
                        gap:12px;
                        padding:18px 20px 14px;
                        border-bottom:1px solid rgba(255,255,255,0.06);
                        background:linear-gradient(180deg, rgba(255,255,255,0.04), transparent);
                    }

                    .analysis-title{margin:0;font-size:1.2rem;letter-spacing:.2px}
                    .analysis-subtitle{margin-top:6px;color:var(--muted);font-size:.92rem}
                    .analysis-close{width:42px;height:42px;border-radius:14px;border:1px solid rgba(255,255,255,0.08);background:rgba(255,255,255,0.04);color:#effcff;cursor:pointer;transition:transform .16s ease, background .16s ease}
                    .analysis-close:hover{transform:translateY(-1px);background:rgba(255,255,255,0.08)}

                    .analysis-body{padding:18px 20px 20px;overflow:auto;flex:1}
                    .analysis-body::-webkit-scrollbar{width:10px}
                    .analysis-body::-webkit-scrollbar-thumb{background:rgba(79,209,197,0.24);border-radius:999px}

                    .analysis-progress-card,
                    .analysis-summary-card,
                    .analysis-log-card{padding:16px;border-radius:20px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.06);box-shadow:inset 0 1px 0 rgba(255,255,255,0.04);margin-bottom:14px}

                    .progress-track{height:12px;border-radius:999px;background:rgba(255,255,255,0.07);overflow:hidden;border:1px solid rgba(255,255,255,0.05)}
                    .progress-fill{height:100%;width:0;background:linear-gradient(90deg,#38bdf8,#4fd1c5,#8b5cf6);box-shadow:0 0 24px rgba(79,209,197,0.3);transition:width .3s ease}

                    .step-list{display:flex;flex-direction:column;gap:10px;margin-top:14px}
                    .step-item{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:14px;background:rgba(255,255,255,0.025);border:1px solid rgba(255,255,255,0.05);opacity:.6;transform:translateY(3px);transition:opacity .24s ease, transform .24s ease, border-color .24s ease, background .24s ease}
                    .step-item.active{opacity:1;transform:translateY(0);border-color:rgba(79,209,197,0.22);background:rgba(79,209,197,0.08)}
                    .step-dot{width:10px;height:10px;border-radius:50%;background:rgba(255,255,255,0.35);box-shadow:0 0 0 0 rgba(79,209,197,0.45)}
                    .step-item.active .step-dot{background:#4fd1c5;animation:analysisPulse 1.4s ease-in-out infinite}
                    @keyframes analysisPulse{0%,100%{box-shadow:0 0 0 0 rgba(79,209,197,0.45)}70%{box-shadow:0 0 0 14px rgba(79,209,197,0)}}

                    .log-window{height:100%;display:flex;flex-direction:column;gap:10px}
                    .log-stream{flex:1;overflow:auto;padding-right:6px}
                    .log-stream::-webkit-scrollbar{width:10px}
                    .log-stream::-webkit-scrollbar-thumb{background:rgba(79,209,197,0.24);border-radius:999px}
                    .log-line{font-family:Consolas, Monaco, monospace;font-size:.9rem;color:#bffcf5;opacity:0;transform:translateY(4px);animation:logIn .22s ease forwards}
                    .log-line.dim{color:#8aa0b2}
                    @keyframes logIn{to{opacity:1;transform:translateY(0)}}
                    .stream-cursor{display:inline-block;width:8px;height:16px;background:#4fd1c5;margin-left:4px;vertical-align:-3px;animation:cursorBlink 1s steps(1) infinite}
                    @keyframes cursorBlink{50%{opacity:0}}

                    .summary-chip-row{display:flex;flex-wrap:wrap;gap:8px}
                    .summary-chip{padding:7px 10px;border-radius:999px;font-size:.75rem;font-weight:800;letter-spacing:.12em;text-transform:uppercase}
                    .summary-chip.ready{background:rgba(44,182,125,0.14);border:1px solid rgba(44,182,125,0.22);color:#8df0bb}
                    .summary-chip.warn{background:rgba(245,179,1,0.14);border:1px solid rgba(245,179,1,0.22);color:#ffd86b}
                    .summary-chip.block{background:rgba(239,68,68,0.14);border:1px solid rgba(239,68,68,0.22);color:#ffb1b1}

                    .summary-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:14px}
                    .summary-stat{padding:14px;border-radius:16px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.06)}
                    .summary-stat .label{display:block;font-size:.72rem;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);margin-bottom:5px}
                    .summary-stat .value{font-size:1.7rem;font-weight:800;color:#effcff}

                    .panel-spacer{height:14px}

                    .summary-actions{display:flex;gap:10px;flex-wrap:wrap;padding:16px 20px 20px;border-top:1px solid rgba(255,255,255,0.06)}
                    .summary-actions .btn{flex:1;min-width:140px}

                    .spinner{width:14px;height:14px;border-radius:50%;border:2px solid rgba(255,255,255,0.35);border-top-color:#4fd1c5;display:inline-block;animation:spin .8s linear infinite;vertical-align:-2px;margin-right:8px}
                    @keyframes spin{to{transform:rotate(360deg)}}

                    .card.analysis-updating{animation:cardPulse 1.1s ease-in-out infinite}
                    @keyframes cardPulse{0%,100%{box-shadow:0 0 0 rgba(79,209,197,0)}50%{box-shadow:0 0 24px rgba(79,209,197,0.14)}}

                    .review-overlay{
                        position:fixed;
                        inset:0;
                        background:rgba(1,8,16,0.38);
                        backdrop-filter:blur(12px);
                        opacity:0;
                        pointer-events:none;
                        transition:opacity .28s ease;
                        z-index:40;
                    }

                    .review-panel{
                        position:fixed;
                        top:18px;
                        right:18px;
                        width:min(420px, calc(100vw - 36px));
                        height:calc(100vh - 36px);
                        background:linear-gradient(180deg, rgba(10,18,28,0.94), rgba(9,13,20,0.92));
                        border:1px solid rgba(79,209,197,0.18);
                        border-radius:24px;
                        box-shadow:0 28px 80px rgba(0,0,0,0.45);
                        transform:translateX(112%);
                        transition:transform .34s cubic-bezier(.2,.8,.2,1);
                        z-index:50;
                        overflow:hidden;
                        display:flex;
                        flex-direction:column;
                    }

                    .review-panel.open{transform:translateX(0)}
                    .review-overlay.open{opacity:1;pointer-events:auto}

                    .review-shell{
                        height:100%;
                        display:flex;
                        flex-direction:column;
                        position:relative;
                        background:
                            radial-gradient(circle at top right, rgba(79,209,197,0.16), transparent 36%),
                            radial-gradient(circle at bottom left, rgba(56,189,248,0.10), transparent 28%),
                            linear-gradient(180deg, rgba(255,255,255,0.02), transparent 24%);
                    }

                    .review-shell::before{
                        content:'';
                        position:absolute;
                        inset:0;
                        pointer-events:none;
                        background:linear-gradient(180deg, transparent 0%, rgba(79,209,197,0.07) 50%, transparent 100%);
                        background-size:100% 220px;
                        animation:scanline 5.5s linear infinite;
                        opacity:0.8;
                    }

                    @keyframes scanline{
                        0%{transform:translateY(-40%)}
                        100%{transform:translateY(140%)}
                    }

                    .review-top{
                        display:flex;
                        align-items:flex-start;
                        justify-content:space-between;
                        gap:14px;
                        padding:18px 18px 14px;
                        border-bottom:1px solid rgba(255,255,255,0.06);
                        background:linear-gradient(180deg, rgba(255,255,255,0.03), transparent);
                    }

                    .review-title{margin:4px 0 0;font-size:1.15rem;letter-spacing:0.3px}
                    .review-badge{display:inline-flex;align-items:center;gap:8px;padding:7px 10px;border-radius:999px;background:rgba(79,209,197,0.12);border:1px solid rgba(79,209,197,0.18);font-size:0.78rem;font-weight:800;color:#bffcf5}
                    .review-close{
                        width:40px;height:40px;border-radius:12px;border:1px solid rgba(255,255,255,0.10);
                        background:rgba(255,255,255,0.04);color:#dff5ff;cursor:pointer;font-size:18px;
                        transition:transform .16s ease, background .16s ease;
                    }
                    .review-close:hover{transform:translateY(-1px);background:rgba(255,255,255,0.09)}

                    .review-body{
                        position:relative;
                        padding:16px 18px 18px;
                        overflow:auto;
                        flex:1;
                    }

                    .review-body::-webkit-scrollbar{width:10px}
                    .review-body::-webkit-scrollbar-thumb{background:rgba(79,209,197,0.24);border-radius:999px}

                    .review-card{
                        padding:14px;
                        border-radius:18px;
                        background:rgba(255,255,255,0.04);
                        border:1px solid rgba(255,255,255,0.06);
                        box-shadow:inset 0 1px 0 rgba(255,255,255,0.04);
                        margin-bottom:12px;
                    }

                    .review-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
                    .review-kv{padding:12px;border-radius:14px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.05)}
                    .review-kv .label{display:block;font-size:0.72rem;letter-spacing:0.14em;color:var(--muted);text-transform:uppercase;margin-bottom:5px}
                    .review-kv .value{font-weight:800;color:#effcff;font-size:0.96rem;word-break:break-word}

                    .chip-row{display:flex;flex-wrap:wrap;gap:8px}
                    .ai-chip{padding:7px 10px;border-radius:999px;font-size:0.74rem;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;border:1px solid transparent}
                    .ai-chip.ready{background:rgba(44,182,125,0.14);border-color:rgba(44,182,125,0.22);color:#8df0bb}
                    .ai-chip.warning{background:rgba(245,179,1,0.14);border-color:rgba(245,179,1,0.22);color:#ffd86b}
                    .ai-chip.blocked{background:rgba(239,68,68,0.14);border-color:rgba(239,68,68,0.22);color:#ffb1b1}

                    .timeline{display:flex;flex-direction:column;gap:10px}
                    .timeline-step{
                        display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:14px;
                        border:1px solid rgba(255,255,255,0.05);background:rgba(255,255,255,0.025);
                        transform:translateX(10px);opacity:0.56;transition:transform .24s ease, opacity .24s ease, border-color .24s ease, background .24s ease;
                    }
                    .timeline-step.active{transform:translateX(0);opacity:1;border-color:rgba(79,209,197,0.22);background:rgba(79,209,197,0.08)}
                    .timeline-step .dot{width:10px;height:10px;border-radius:50%;background:rgba(255,255,255,0.28);box-shadow:0 0 0 0 rgba(79,209,197,0.34);transition:background .24s ease, box-shadow .24s ease}
                    .timeline-step.active .dot{background:#4fd1c5;box-shadow:0 0 18px rgba(79,209,197,0.45);animation:pulseDot 1.4s ease-in-out infinite}
                    @keyframes pulseDot{0%,100%{transform:scale(1)}50%{transform:scale(1.18)}}

                    .confidence-meter{height:12px;border-radius:999px;background:rgba(255,255,255,0.06);overflow:hidden;border:1px solid rgba(255,255,255,0.05)}
                    .confidence-fill{height:100%;width:0%;border-radius:999px;background:linear-gradient(90deg,#38bdf8,#4fd1c5,#2cb67d);box-shadow:0 0 24px rgba(79,209,197,0.30);transition:width .45s ease}

                    .code-block{
                        margin-top:8px;padding:12px 14px;border-radius:14px;
                        background:rgba(3,10,16,0.72);border:1px solid rgba(79,209,197,0.14);
                        font-family:Consolas, Monaco, monospace;font-size:0.92rem;color:#bffcf5;
                        overflow:auto;white-space:pre-wrap;word-break:break-word;
                    }

                    .review-empty{
                        padding:14px;border-radius:14px;border:1px dashed rgba(79,209,197,0.18);
                        background:rgba(255,255,255,0.02);color:#cde7ea;
                    }

                    .review-actions{
                        display:flex;gap:10px;flex-wrap:wrap;padding:14px 18px 18px;border-top:1px solid rgba(255,255,255,0.06);
                        background:linear-gradient(180deg, transparent, rgba(255,255,255,0.02));
                    }

                    .review-actions .btn{flex:1;min-width:120px;transition:transform .16s ease, box-shadow .16s ease, background .16s ease}
                    .review-actions .btn:hover{transform:translateY(-1px);box-shadow:0 10px 24px rgba(0,0,0,0.2)}

                    .review-glow{
                        position:absolute;inset:-30%;pointer-events:none;
                        background:radial-gradient(circle at 50% 10%, rgba(79,209,197,0.12), transparent 28%);
                        filter:blur(12px);animation:glowFloat 8s ease-in-out infinite;
                    }

                    @keyframes glowFloat{0%,100%{transform:translate3d(0,0,0)}50%{transform:translate3d(0,-8px,0)}}

                    .pulse-ring{
                        width:12px;height:12px;border-radius:50%;background:#4fd1c5;box-shadow:0 0 0 rgba(79,209,197,0.45);
                        animation:pulseRing 1.8s ease-in-out infinite;
                    }
                    @keyframes pulseRing{0%{box-shadow:0 0 0 0 rgba(79,209,197,0.45)}70%{box-shadow:0 0 0 14px rgba(79,209,197,0)}100%{box-shadow:0 0 0 0 rgba(79,209,197,0)}}

                    footer{margin-top:26px;display:flex;justify-content:space-between;align-items:center;color:var(--muted);font-size:0.88rem}

                    @media(max-width:900px){.top-grid{grid-template-columns:1fr}.projects{grid-template-columns:repeat(auto-fill,minmax(220px,1fr))}}
                    @media(max-width:900px){
                        .review-panel{top:auto;right:0;bottom:0;left:0;width:100%;height:min(86vh,760px);border-radius:22px 22px 0 0;transform:translateY(110%)}
                        .review-panel.open{transform:translateY(0)}
                    }
                </style>
            </head>
            <body>
                <div class="wrap">
                    <header>
                        <div class="brand">
                            <div class="logo">G</div>
                            <div>
                                <h1>DEEHOST — AI Control Center</h1>
                                <div class="small">Gemma-powered workspace for instant deployment intelligence</div>
                            </div>
                        </div>
                        <div class="user">
                            <div class="avatar"><img src="${req.user.photos[0].value}" width="44"/></div>
                            <div class="user-copy">
                                <div class="small">Signed in as</div>
                                <div class="name">${req.user.displayName}</div>
                                <div class="small">${req.user.emails?.[0]?.value || ''}</div>
                            </div>
                        </div>
                    </header>

                    <div class="top-grid">
                        <div>
                            <div class="panel">
                                <div style="display:flex;justify-content:space-between;align-items:center">
                                    <div>
                                        <h2 style="margin:0">Gemma Workspace Insights</h2>
                                        <div class="small">Live AI overview of your projects and deployment health</div>
                                    </div>
                                    <div class="controls">
                                        <button id="analyzeAllBtn" class="btn btn-ghost">Analyze All Projects</button>
                                        <button id="deployDockerBtn" class="btn btn-primary" style="background:linear-gradient(135deg, #38bdf8, #2563eb); color:#ffffff; font-weight:800;">🐳 Deploy Container (Dockerfile)</button>
                                        <a href="/drive-files" class="btn btn-ghost">Drive Files</a>
                                    </div>
                                </div>

                                <div style="margin-top:14px" class="insights">
                                    <div class="insight"><h3>Projects Ready</h3><div id="insReady" class="value">—</div></div>
                                    <div class="insight"><h3>Projects With Warnings</h3><div id="insWarn" class="value">—</div></div>
                                    <div class="insight"><h3>Blocked Projects</h3><div id="insBlocked" class="value">—</div></div>
                                </div>
                            </div>

                            <div class="panel" style="margin-top:12px">
                                <h3 style="margin:0">Projects</h3>
                                <div id="projects" class="projects" style="margin-top:12px"></div>
                            </div>
                        </div>

                        <aside>
                            <div class="panel">
                                <h3 style="margin-top:0">Workspace Summary</h3>
                                <div id="workspaceSummary" style="margin-top:10px" class="small">Gemma scanned your workspace — insights will appear here.</div>
                                <div style="margin-top:12px"><strong>Powered by Local Gemma AI</strong></div>
                            </div>
                        </aside>
                    </div>

                    <footer>
                        <div>© DEEHOST</div>
                        <div>Gemma AI Control Center</div>
                    </footer>
                </div>

                <div id="analysisOverlay" class="analysis-overlay" aria-hidden="true">
                    <div class="analysis-shell">
                        <section class="analysis-panel">
                            <div class="analysis-header">
                                <div>
                                    <div class="review-badge"><span class="pulse-ring"></span> Gemma AI Workspace Analysis</div>
                                    <h2 class="analysis-title">Gemma AI Workspace Analysis</h2>
                                    <div class="analysis-subtitle" id="analysisSubtitle">Preparing workspace intelligence stream...</div>
                                </div>
                                <button id="analysisCloseBtn" class="analysis-close" aria-label="Close analysis">×</button>
                            </div>
                            <div class="analysis-body">
                                <div class="analysis-progress-card">
                                    <div class="small" id="analysisProjectLabel">Waiting for analysis to begin</div>
                                    <div style="margin-top:10px" class="progress-track"><div id="analysisProgressFill" class="progress-fill"></div></div>
                                    <div class="step-list" id="analysisStepList">
                                        <div class="step-item"><span class="step-dot"></span><span>Scanning project structure</span></div>
                                        <div class="step-item"><span class="step-dot"></span><span>Detecting framework</span></div>
                                        <div class="step-item"><span class="step-dot"></span><span>Calculating readiness score</span></div>
                                        <div class="step-item"><span class="step-dot"></span><span>Reviewing optimization opportunities</span></div>
                                        <div class="step-item"><span class="step-dot"></span><span>Generating deployment intelligence</span></div>
                                    </div>
                                </div>

                                <div class="analysis-log-card">
                                    <h3 style="margin:0 0 10px">Live Status Stream</h3>
                                    <div class="log-window">
                                        <div id="analysisLog" class="log-stream"></div>
                                        <div class="small dim"><span class="stream-cursor"></span> streaming Gemma diagnostics</div>
                                    </div>
                                </div>
                            </div>
                        </section>

                        <section class="summary-panel">
                            <div class="summary-header">
                                <div>
                                    <div class="review-badge"><span class="pulse-ring"></span> Workspace Summary</div>
                                    <h2 class="analysis-title" style="margin-top:8px">Deployment Intelligence</h2>
                                    <div class="analysis-subtitle">Cards update live as each project completes analysis.</div>
                                </div>
                            </div>
                            <div class="analysis-body">
                                <div class="analysis-summary-card">
                                    <div class="summary-chip-row" id="analysisStatusChips"></div>
                                    <div class="summary-stats">
                                        <div class="summary-stat"><span class="label">Projects Ready</span><div class="value" id="summaryReady">0</div></div>
                                        <div class="summary-stat"><span class="label">Warnings</span><div class="value" id="summaryWarn">0</div></div>
                                        <div class="summary-stat"><span class="label">Blocked</span><div class="value" id="summaryBlocked">0</div></div>
                                    </div>
                                    <div class="panel-spacer"></div>
                                    <div class="small">Powered by Local Gemma Runtime</div>
                                </div>

                                <div class="analysis-summary-card">
                                    <h3 style="margin:0 0 10px">Current Project</h3>
                                    <div class="review-empty" id="analysisCurrentProject">No project selected.</div>
                                </div>

                                <div class="analysis-summary-card">
                                    <h3 style="margin:0 0 10px">Workspace Timeline</h3>
                                    <div class="step-list" id="workspaceTimeline">
                                        <div class="step-item"><span class="step-dot"></span><span>Gemma scanning project structure</span></div>
                                        <div class="step-item"><span class="step-dot"></span><span>Framework detection and scoring</span></div>
                                        <div class="step-item"><span class="step-dot"></span><span>Optimization review</span></div>
                                        <div class="step-item"><span class="step-dot"></span><span>Card state refresh</span></div>
                                    </div>
                                </div>
                            </div>
                            <div class="summary-actions">
                                <button id="analysisDismissBtn" class="btn btn-ghost">Close</button>
                            </div>
                        </section>
                    </div>
                </div>

                <script>
                    window.__PROJECTS = ${JSON.stringify(projectsData)};

                    function el(tag, cls){ const d=document.createElement(tag); if(cls) d.className=cls; return d }

                    const projectsRoot = document.getElementById('projects');
                    const analyzeAllBtn = document.getElementById('analyzeAllBtn');
                    const insReady = document.getElementById('insReady');
                    const insWarn = document.getElementById('insWarn');
                    const insBlocked = document.getElementById('insBlocked');
                    const workspaceSummary = document.getElementById('workspaceSummary');
                    const analysisOverlay = document.getElementById('analysisOverlay');
                    const analysisCloseBtn = document.getElementById('analysisCloseBtn');
                    const analysisDismissBtn = document.getElementById('analysisDismissBtn');
                    const analysisSubtitle = document.getElementById('analysisSubtitle');
                    const analysisProjectLabel = document.getElementById('analysisProjectLabel');
                    const analysisProgressFill = document.getElementById('analysisProgressFill');
                    const analysisLog = document.getElementById('analysisLog');
                    const analysisStatusChips = document.getElementById('analysisStatusChips');
                    const analysisCurrentProject = document.getElementById('analysisCurrentProject');
                    const summaryReady = document.getElementById('summaryReady');
                    const summaryWarn = document.getElementById('summaryWarn');
                    const summaryBlocked = document.getElementById('summaryBlocked');
                    const analysisStepList = document.getElementById('analysisStepList');
                    const workspaceTimeline = document.getElementById('workspaceTimeline');

                    const cards = {};
                    let activeAnalysis = false;
                    let analysisRunId = 0;
                    let logTimer = null;

                    function normalizeStatus(value){
                        const status = (value || '').toLowerCase();
                        if (status === 'ready') return 'ready';
                        if (status === 'blocked') return 'blocked';
                        return 'warning';
                    }

                    function toArray(value){
                        if (Array.isArray(value)) return value;
                        if (value == null || value === '') return [];
                        return [{ title: '', message: String(value) }];
                    }

                    function statusChipHtml(status){
                        var normalized = normalizeStatus(status);
                        if (normalized === 'ready') return '<span class="summary-chip ready">READY</span>';
                        if (normalized === 'blocked') return '<span class="summary-chip block">BLOCKED</span>';
                        return '<span class="summary-chip warn">WARNING</span>';
                    }

                    function getProjectLabel(project){
                        return (project.config && project.config.name) || project.name || 'Unknown project';
                    }

                    function appendLogLine(text, dim){
                        var line = document.createElement('div');
                        line.className = 'log-line' + (dim ? ' dim' : '');
                        line.textContent = text;
                        analysisLog.appendChild(line);
                        analysisLog.scrollTop = analysisLog.scrollHeight;
                    }

                    function setStepActive(index){
                        var steps = analysisStepList.querySelectorAll('.step-item');
                        steps.forEach(function(step, stepIndex){
                            step.classList.toggle('active', stepIndex <= index);
                        });
                        var workspaceSteps = workspaceTimeline.querySelectorAll('.step-item');
                        workspaceSteps.forEach(function(step, stepIndex){
                            step.classList.toggle('active', stepIndex <= Math.min(index, workspaceSteps.length - 1));
                        });
                    }

                    function openAnalysisOverlay(){
                        analysisOverlay.classList.add('open');
                        analysisOverlay.setAttribute('aria-hidden', 'false');
                        document.body.style.overflow = 'hidden';
                    }

                    function closeAnalysisOverlay(){
                        activeAnalysis = false;
                        analysisOverlay.classList.remove('open');
                        analysisOverlay.setAttribute('aria-hidden', 'true');
                        document.body.style.overflow = '';
                        stopAnalysisTimers();
                        analyzeAllBtn.disabled = false;
                        analyzeAllBtn.innerHTML = 'Analyze All Projects';
                    }

                    function stopAnalysisTimers(){
                        if (logTimer) {
                            clearInterval(logTimer);
                            logTimer = null;
                        }
                    }

                    function resetAnalysisUI(){
                        analysisLog.innerHTML = '';
                        analysisProgressFill.style.width = '0%';
                        analysisProjectLabel.textContent = 'Waiting for analysis to begin';
                        analysisSubtitle.textContent = 'Preparing workspace intelligence stream...';
                        analysisCurrentProject.textContent = 'No project selected.';
                        analysisStatusChips.innerHTML = '';
                        summaryReady.textContent = '0';
                        summaryWarn.textContent = '0';
                        summaryBlocked.textContent = '0';
                        setStepActive(-1);
                    }

                    function applyAnalysisResultToCard(id, data){
                        var c = cards[id]; if (!c) return;
                        c.latestStatus = data;
                        var status = (data && data.status) || 'unknown';
                        var score = Number.isFinite(data?.readinessScore) ? data.readinessScore : 0;
                        c.statusEl.textContent = String(status).toUpperCase();
                        c.frameworkEl.textContent = data?.framework || 'Unknown';
                        c.fill.style.width = Math.max(0,Math.min(100,score)) + '%';
                        c.lastEl.textContent = 'Last analysis: ' + (data?.timestamp || data?.updatedAt || 'just now');

                        var problems = data?.deploymentProblems || [];
                        var hasSev = problems.some(function(p){ return ['high','critical'].includes((p.severity||'').toLowerCase()); });
                        var blocked = (data?.status||'').toLowerCase() === 'blocked';

                        c.riskEl.textContent = '🛡 Risk: ' + (blocked ? 'BLOCKED' : hasSev ? 'HIGH' : 'LOW');

                        c.card.classList.remove('glow-good','glow-warn','glow-bad','analysis-updating');
                        if (blocked) c.card.classList.add('glow-bad');
                        else if (hasSev) c.card.classList.add('glow-warn');
                        else c.card.classList.add('glow-good');
                    }

                    async function analyzeProject(id){
                        const c = cards[id]; if(!c) return null;
                        c.statusEl.textContent='ANALYZING';
                        c.card.classList.add('analysis-updating');
                        const res = await fetch('/api/ai/analyze/' + encodeURIComponent(id),{method:'POST'});
                        if(!res.ok) { c.statusEl.textContent='ERROR'; c.card.classList.remove('analysis-updating'); return null; }
                        const json = await res.json();
                        c.card.classList.remove('analysis-updating');
                        if (json && json.data) {
                            applyAnalysisResultToCard(id, json.data);
                            return json.data;
                        }
                        return null;
                    }

                    function createCard(p){
                        const card = el('div','card');
                        card.dataset.id = p.id;

                        const h = el('h4'); h.textContent = p.config.name || p.name;
                        card.appendChild(h);

                        const meta = el('div','meta-row');
                        const status = el('div','status-badge glow-warn'); status.textContent='ANALYZING';
                        meta.appendChild(status);
                        meta.appendChild(el('div','small'));
                        card.appendChild(meta);

                        const row = el('div'); row.style.marginTop='8px';
                        row.innerHTML = '<div class="small">⚡ Framework: <span class="framework">-</span></div>';
                        card.appendChild(row);

                        const risk = el('div','small'); risk.style.marginTop='6px'; risk.textContent='🛡 Risk: -'; card.appendChild(risk);

                        const readinessWrap = el('div','readiness'); const fill = el('div','fill'); readinessWrap.appendChild(fill); card.appendChild(readinessWrap);

                        const last = el('div','small'); last.style.marginTop='8px'; last.textContent='Last analysis: —'; card.appendChild(last);

                        const actions = el('div','card-actions');
                        if (p.source === 'docker' || p.source === 'docker-compose') {
                            const open = el('a','btn btn-primary');
                            open.href = 'http://localhost:' + p.hostPort;
                            open.target = '_blank';
                            open.textContent = '🚀 Open Container';
                            actions.appendChild(open);

                            const toggleBtn = el('button', 'btn btn-ghost');
                            toggleBtn.textContent = p.containerStatus === 'stopped' ? '▶ Start' : '⏹ Stop';
                            toggleBtn.onclick = async () => {
                                const action = p.containerStatus === 'stopped' ? 'start' : 'stop';
                                toggleBtn.disabled = true;
                                toggleBtn.textContent = '...';
                                try {
                                    const r = await fetch('/api/docker/' + action + '/' + encodeURIComponent(p.slug), { method: 'POST' });
                                    if (r.ok) {
                                        p.containerStatus = action === 'start' ? 'running' : 'stopped';
                                        toggleBtn.textContent = p.containerStatus === 'stopped' ? '▶ Start' : '⏹ Stop';
                                        alert('Container ' + action + 'ed successfully!');
                                    }
                                } catch (e) { alert('Action failed: ' + e.message); }
                                toggleBtn.disabled = false;
                            };
                            actions.appendChild(toggleBtn);

                            const logsBtn = el('button', 'btn btn-ghost');
                            logsBtn.textContent = '📜 Logs';
                            logsBtn.onclick = async () => {
                                try {
                                    const r = await fetch('/api/docker/logs/' + encodeURIComponent(p.slug));
                                    const j = await r.json();
                                    alert('--- Docker Logs for ' + p.name + ' ---\\n\\n' + (j.logs || 'No logs available'));
                                } catch (e) { alert('Failed to fetch logs: ' + e.message); }
                            };
                            actions.appendChild(logsBtn);
                        } else if (p.isDeployed && p.slug) {
                            const open = el('a','btn btn-primary');
                            open.href = '/' + encodeURIComponent(p.slug);
                            open.textContent = '🚀 Open Site';
                            actions.appendChild(open);
                        } else {
                            const deploy = el('a','btn btn-primary');
                            deploy.href = '/deploy/' + encodeURIComponent(p.id) + '?slug=' + encodeURIComponent(p.config.name||p.name);
                            deploy.textContent = 'Deploy';
                            actions.appendChild(deploy);
                        }
                        card.appendChild(actions);

                        projectsRoot.appendChild(card);

                        cards[p.id] = { card, statusEl: status, frameworkEl: card.querySelector('.framework'), fill, lastEl: last, riskEl: risk, latestStatus: null };
                    }

                    function renderProjects(){
                        projectsRoot.innerHTML='';
                        window.__PROJECTS.forEach(createCard);
                    }

                    async function fetchStatus(id){
                        try{
                            const res = await fetch('/api/ai/status/' + encodeURIComponent(id));
                            if(!res.ok) return null;
                            const j = await res.json();
                            return j.data || j;
                        }catch(e){return null}
                    }

                    async function updateCardWithStatus(id, data){
                        const c = cards[id]; if(!c) return;
                        c.latestStatus = data;
                        const status = (data && data.status) || 'unknown';
                        const score = Number.isFinite(data?.readinessScore)? data.readinessScore:0;
                        c.statusEl.textContent = (status||'unknown').toUpperCase();
                        c.frameworkEl.textContent = data?.framework || 'Unknown';
                        c.fill.style.width = Math.max(0,Math.min(100,score)) + '%';
                        c.lastEl.textContent = 'Last analysis: ' + (data?.updatedAt || 'just now');

                        // risk
                        const problems = data?.deploymentProblems || [];
                        const hasSev = problems.some(p=>['high','critical'].includes((p.severity||'').toLowerCase()));
                        const blocked = (data?.status||'').toLowerCase() === 'blocked';

                        c.riskEl.textContent = '🛡 Risk: ' + (blocked? 'BLOCKED' : hasSev? 'HIGH' : 'LOW');

                        c.card.classList.remove('glow-good','glow-warn','glow-bad');
                        if(blocked) c.card.classList.add('glow-bad');
                        else if(hasSev) c.card.classList.add('glow-warn');
                        else c.card.classList.add('glow-good');
                    }

                    async function updateAllStatuses(){
                        let ready=0,warn=0,blocked=0;
                        await Promise.all(window.__PROJECTS.map(async p=>{
                            const s = await fetchStatus(p.id);
                            if(s){
                                await updateCardWithStatus(p.id,s);
                                const st=(s.status||'').toLowerCase();
                                if(st==='ready') ready++;
                                else if(st==='needs_fixes') warn++;
                                else if(st==='blocked') blocked++;
                            }
                        }));
                        insReady.textContent = ready;
                        insWarn.textContent = warn;
                        insBlocked.textContent = blocked;
                        workspaceSummary.textContent = 'Gemma scanned your workspace and found: ' + ready + ' deployment-ready, ' + warn + ' need optimization, ' + blocked + ' blocked projects.';
                    }

                    async function runWorkspaceAnalysis(){
                        if (activeAnalysis) return;
                        activeAnalysis = true;
                        analysisRunId += 1;
                        const runId = analysisRunId;
                        const projects = window.__PROJECTS.slice();
                        let ready = 0, warn = 0, blocked = 0;

                        openAnalysisOverlay();
                        resetAnalysisUI();
                        analyzeAllBtn.disabled = true;
                        analyzeAllBtn.innerHTML = '<span class="spinner"></span>Gemma Analyzing Workspace...';
                        analysisStatusChips.innerHTML = '<span class="summary-chip warn">ANALYZING</span>';

                        for (let i = 0; i < projects.length; i++) {
                            if (runId !== analysisRunId) break;
                            const project = projects[i];
                            const label = getProjectLabel(project);

                            analysisProjectLabel.textContent = 'Analyzing ' + label + ' (' + (i + 1) + '/' + projects.length + ')';
                            analysisCurrentProject.textContent = 'Currently analyzing: ' + label;
                            analysisSubtitle.textContent = 'Gemma is processing ' + label + '...';
                            analysisProgressFill.style.width = Math.round((i / Math.max(1, projects.length)) * 100) + '%';
                            analysisLog.innerHTML = analysisLog.innerHTML || '';

                            const stepText = [
                                'Scanning project structure',
                                'Detecting framework',
                                'Calculating readiness score',
                                'Reviewing optimization opportunities',
                                'Generating deployment intelligence'
                            ];

                            for (let s = 0; s < stepText.length; s++) {
                                if (runId !== analysisRunId) break;
                                setStepActive(s);
                                appendLogLine('[' + new Date().toLocaleTimeString([], { hour12: false }) + '] ' + stepText[s] + ' for ' + label + '...');
                                await new Promise(resolve => setTimeout(resolve, 160));
                            }

                            appendLogLine('[' + new Date().toLocaleTimeString([], { hour12: false }) + '] Gemma scanning project structure...');
                            const result = await analyzeProject(project.id);
                            if (!result) continue;

                            const status = (result.status || 'unknown').toLowerCase();
                            if (status === 'ready') ready += 1;
                            else if (status === 'needs_fixes') warn += 1;
                            else if (status === 'blocked') blocked += 1;

                            applyAnalysisResultToCard(project.id, result);
                            analysisStatusChips.innerHTML = statusChipHtml(status) + '<span class="summary-chip ready">READY ' + ready + '</span><span class="summary-chip warn">WARNING ' + warn + '</span><span class="summary-chip block">BLOCKED ' + blocked + '</span>';
                            analysisProgressFill.style.width = Math.round(((i + 1) / projects.length) * 100) + '%';

                            appendLogLine('[' + new Date().toLocaleTimeString([], { hour12: false }) + '] Framework detected: ' + (result.framework || 'Unknown'));
                            appendLogLine('[' + new Date().toLocaleTimeString([], { hour12: false }) + '] Deployment readiness score: ' + Math.round(Number.isFinite(result.readinessScore) ? result.readinessScore : 0));
                            appendLogLine('[' + new Date().toLocaleTimeString([], { hour12: false }) + '] Optimization review complete');
                            appendLogLine('[' + new Date().toLocaleTimeString([], { hour12: false }) + '] ' + label + ' complete.', true);

                            await new Promise(resolve => setTimeout(resolve, 220));
                        }

                        if (runId !== analysisRunId) return;

                        analysisProjectLabel.textContent = 'Gemma workspace analysis complete';
                        analysisCurrentProject.textContent = 'Gemma Workspace Analysis Complete';
                        analysisSubtitle.textContent = 'Gemma Workspace Analysis Complete';
                        analysisProgressFill.style.width = '100%';
                        summaryReady.textContent = ready;
                        summaryWarn.textContent = warn;
                        summaryBlocked.textContent = blocked;
                        analysisStatusChips.innerHTML = '<span class="summary-chip ready">READY ' + ready + '</span><span class="summary-chip warn">WARNING ' + warn + '</span><span class="summary-chip block">BLOCKED ' + blocked + '</span>';
                        appendLogLine('[' + new Date().toLocaleTimeString([], { hour12: false }) + '] Workspace analysis complete.', true);
                        appendLogLine('[' + new Date().toLocaleTimeString([], { hour12: false }) + '] Powered by Local Gemma Runtime', true);

                        activeAnalysis = false;
                        stopAnalysisTimers();
                        analyzeAllBtn.disabled = false;
                        analyzeAllBtn.innerHTML = 'Analyze All Projects';
                    }

                    analyzeAllBtn.addEventListener('click', runWorkspaceAnalysis);

                    analysisOverlay.addEventListener('click', function(event){
                        if (event.target === analysisOverlay) closeAnalysisOverlay();
                    });
                    analysisCloseBtn.addEventListener('click', closeAnalysisOverlay);
                    analysisDismissBtn.addEventListener('click', closeAnalysisOverlay);

                    document.addEventListener('keydown', function(event){
                        if (event.key === 'Escape') closeAnalysisOverlay();
                    });

                    // init
                    renderProjects();
                    setTimeout(()=>updateAllStatuses(),400);
                </script>

                <!-- Docker Deploy Modal -->
                <div id="dockerModal" style="display:none; position:fixed; inset:0; z-index:999; background:rgba(2,8,18,0.85); backdrop-filter:blur(12px); align-items:center; justify-content:center; padding:18px;">
                    <div style="background:#0b1728; border:1px solid rgba(56,189,248,0.25); border-radius:20px; width:min(520px, 95vw); padding:24px; color:#eaf3ff; box-shadow:0 24px 80px rgba(0,0,0,0.6);">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">
                            <h3 style="margin:0; font-size:1.25rem;">🐳 Deploy Container from GitHub (Dockerfile Required)</h3>
                            <button id="closeDockerModal" style="background:none; border:none; color:#acc2d8; font-size:1.6rem; cursor:pointer;">&times;</button>
                        </div>
                        <form id="dockerDeployForm">
                            <label style="display:block; font-size:0.86rem; margin-bottom:6px; color:#acc2d8;">GitHub Repository URL</label>
                            <input type="url" id="dockerRepoUrl" placeholder="https://github.com/owner/repository" required style="width:100%; box-sizing:border-box; padding:12px 14px; border-radius:10px; border:1px solid rgba(56,189,248,0.25); background:rgba(255,255,255,0.04); color:#fff; font-size:0.95rem; margin-bottom:14px;" />

                            <label style="display:block; font-size:0.86rem; margin-bottom:6px; color:#acc2d8;">Branch (Default: main)</label>
                            <input type="text" id="dockerBranch" value="main" style="width:100%; box-sizing:border-box; padding:12px 14px; border-radius:10px; border:1px solid rgba(56,189,248,0.25); background:rgba(255,255,255,0.04); color:#fff; font-size:0.95rem; margin-bottom:14px;" />

                            <label style="display:block; font-size:0.86rem; margin-bottom:6px; color:#acc2d8;">Custom Host Port (Optional - Auto assigned if blank)</label>
                            <input type="number" id="dockerCustomPort" placeholder="e.g. 8085" style="width:100%; box-sizing:border-box; padding:12px 14px; border-radius:10px; border:1px solid rgba(56,189,248,0.25); background:rgba(255,255,255,0.04); color:#fff; font-size:0.95rem; margin-bottom:16px;" />

                            <div style="display:flex; gap:10px;">
                                <button type="button" id="cancelDockerBtn" class="btn btn-ghost" style="flex:1;">Cancel</button>
                                <button type="submit" id="submitDockerBtn" class="btn btn-primary" style="flex:1; background:linear-gradient(135deg, #38bdf8, #2563eb); color:#ffffff; font-weight:800;">Build & Deploy Container</button>
                            </div>
                            <div id="dockerStatusMsg" style="margin-top:14px; font-size:0.9rem; color:#38bdf8; text-align:center;"></div>
                        </form>
                    </div>
                </div>

                <script>
                    // Docker Container Deploy Modal Handlers
                    const getDockerModal = () => document.getElementById("dockerModal");
                    const deployDockerBtn = document.getElementById("deployDockerBtn");
                    const closeDockerModal = document.getElementById("closeDockerModal");
                    const cancelDockerBtn = document.getElementById("cancelDockerBtn");
                    const dockerDeployForm = document.getElementById("dockerDeployForm");

                    if (deployDockerBtn) deployDockerBtn.onclick = () => { const m = getDockerModal(); if (m) m.style.display = "flex"; };
                    if (closeDockerModal) closeDockerModal.onclick = () => { const m = getDockerModal(); if (m) m.style.display = "none"; };
                    if (cancelDockerBtn) cancelDockerBtn.onclick = () => { const m = getDockerModal(); if (m) m.style.display = "none"; };

                    if (dockerDeployForm) {
                        dockerDeployForm.onsubmit = async (e) => {
                            e.preventDefault();
                            const repoUrl = document.getElementById("dockerRepoUrl").value;
                            const branch = document.getElementById("dockerBranch").value || "main";
                            const customPort = document.getElementById("dockerCustomPort").value;
                            const dockerStatusMsg = document.getElementById("dockerStatusMsg");
                            const submitBtn = document.getElementById("submitDockerBtn");

                            if (dockerStatusMsg) dockerStatusMsg.textContent = "🐳 Cloning, Building Docker image & Starting container... Please wait (~30s)";
                            if (submitBtn) submitBtn.disabled = true;

                            try {
                                const res = await fetch("/api/docker/deploy", {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ repoUrl, branch, customPort })
                                });

                                const result = await res.json();
                                if (!res.ok || !result.success) {
                                    throw new Error(result.error || "Container deployment failed");
                                }

                                if (dockerStatusMsg) dockerStatusMsg.textContent = "✅ Container running! Opening live URL...";
                                setTimeout(() => {
                                    window.open(result.data.publicUrl, "_blank");
                                    window.location.reload();
                                }, 1000);
                            } catch (err) {
                                if (dockerStatusMsg) dockerStatusMsg.textContent = "❌ " + err.message;
                                if (submitBtn) submitBtn.disabled = false;
                            }
                        };
                    }
                </script>
            </body>
            </html>`);
        
    } catch (error) {

        console.log(error);

        res.send("Dashboard Error");
    }
});


// ==============================
// GOOGLE AUTH
// ==============================

app.get("/auth/google",

    passport.authenticate("google", {
        scope: [
            "profile",
            "email",
            "https://www.googleapis.com/auth/drive"
        ]
    })
);

app.get("/auth/google/callback",

    passport.authenticate("google", {
        failureRedirect: "/"
    }),

    (req, res) => {
        res.redirect("/");
    }
);


// ==============================
// LOGOUT
// ==============================

app.get("/logout", (req, res) => {

    req.logout(() => {
        res.redirect("/");
    });
});


// ==============================
// DRIVE FILES
// ==============================

app.get("/drive-files", async (req, res) => {

    try {

        if (!req.user) {
            return res.send("Please login first");
        }

        const oauth2Client = new google.auth.OAuth2();

        oauth2Client.setCredentials({
            access_token: req.user.accessToken
        });

        const drive = google.drive({
            version: "v3",
            auth: oauth2Client
        });

        const response = await drive.files.list({
            q: "trashed = false",
            pageSize: 50,
            fields: "files(id, name)"
        });

        let html = `
            <body style="
                background:black;
                color:white;
                font-family:Arial;
                padding:30px;
            ">

            <h1>📂 Your Google Drive Files</h1>

            <ul>
        `;

        response.data.files.forEach(file => {
            html += `<li>${file.name}</li>`;
        });

        html += `
            </ul>

            <br>

            <a href="/" style="color:cyan;">
                ⬅ Back
            </a>

            </body>
        `;

        res.send(html);

    } catch (error) {

        console.log(error);

        res.send("Error loading Drive files");
    }
});


// ==============================
// ROUTES
// ==============================

app.use("/api", aiRoutes);
app.use("/", deployRoutes);
app.use("/", dockerRoutes);
app.use("/", siteRoutes);


// ==============================
// SERVER
// ==============================
const PORT = process.env.PORT || 3000;
app.listen(PORT, async () => {
    console.log(`🚀 DEEHOST running on port ${PORT}`);
    await dbService.initDb();
});