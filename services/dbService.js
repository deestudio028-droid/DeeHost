const { Pool } = require("pg");
const fs = require("fs-extra");
const path = require("path");

class DBService {
    constructor() {
        this.pool = null;
        this.initialized = false;
    }

    getPool() {
        if (!this.pool) {
            const connectionString = process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/deehost";
            this.pool = new Pool({ connectionString });
        }
        return this.pool;
    }

    async initDb() {
        if (this.initialized) return;

        try {
            const pool = this.getPool();

            // Create deployments table
            await pool.query(`
                CREATE TABLE IF NOT EXISTS deployments (
                    slug VARCHAR(255) PRIMARY KEY,
                    folder_id VARCHAR(255),
                    entry_file_id VARCHAR(255),
                    css_file_id VARCHAR(255),
                    js_file_id VARCHAR(255),
                    config_file_id VARCHAR(255),
                    access_token TEXT,
                    is_public BOOLEAN DEFAULT TRUE,
                    source VARCHAR(50) DEFAULT 'gdrive',
                    project_type VARCHAR(50) DEFAULT 'auto',
                    repo_url TEXT,
                    branch VARCHAR(100) DEFAULT 'main',
                    build_command TEXT,
                    output_dir VARCHAR(255),
                    local_path TEXT,
                    entry_html_path VARCHAR(255) DEFAULT 'index.html',
                    container_id TEXT,
                    container_name TEXT,
                    host_port INT,
                    container_port INT,
                    container_status VARCHAR(50) DEFAULT 'running',
                    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
                );
            `);

            // Add columns for existing tables if missing
            await pool.query(`
                ALTER TABLE deployments ADD COLUMN IF NOT EXISTS source VARCHAR(50) DEFAULT 'gdrive';
                ALTER TABLE deployments ADD COLUMN IF NOT EXISTS project_type VARCHAR(50) DEFAULT 'auto';
                ALTER TABLE deployments ADD COLUMN IF NOT EXISTS repo_url TEXT;
                ALTER TABLE deployments ADD COLUMN IF NOT EXISTS branch VARCHAR(100) DEFAULT 'main';
                ALTER TABLE deployments ADD COLUMN IF NOT EXISTS build_command TEXT;
                ALTER TABLE deployments ADD COLUMN IF NOT EXISTS output_dir VARCHAR(255);
                ALTER TABLE deployments ADD COLUMN IF NOT EXISTS local_path TEXT;
                ALTER TABLE deployments ADD COLUMN IF NOT EXISTS entry_html_path VARCHAR(255) DEFAULT 'index.html';
                ALTER TABLE deployments ADD COLUMN IF NOT EXISTS container_id TEXT;
                ALTER TABLE deployments ADD COLUMN IF NOT EXISTS container_name TEXT;
                ALTER TABLE deployments ADD COLUMN IF NOT EXISTS host_port INT;
                ALTER TABLE deployments ADD COLUMN IF NOT EXISTS container_port INT;
                ALTER TABLE deployments ADD COLUMN IF NOT EXISTS container_status VARCHAR(50) DEFAULT 'running';
            `);

            // Create ai_reports table
            await pool.query(`
                CREATE TABLE IF NOT EXISTS ai_reports (
                    id SERIAL PRIMARY KEY,
                    folder_id VARCHAR(255) NOT NULL,
                    user_id VARCHAR(255) DEFAULT 'anonymous',
                    framework VARCHAR(100),
                    confidence VARCHAR(50),
                    readiness_score INT DEFAULT 0,
                    status VARCHAR(50),
                    report_data JSONB,
                    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
                );
            `);

            this.initialized = true;
            console.log("[DB] PostgreSQL tables initialized with dynamic Node project support.");

            // Perform automatic data migration from local JSON files if DB is empty
            await this._migrateLocalData();
        } catch (error) {
            console.error("[DB Error] Failed to initialize PostgreSQL tables:", error.message);
        }
    }

    async _migrateLocalData() {
        try {
            const pool = this.getPool();

            // Migrate deployments.json if table is empty
            const depCheck = await pool.query("SELECT COUNT(*) FROM deployments");
            if (parseInt(depCheck.rows[0].count, 10) === 0 && await fs.pathExists("./deployments.json")) {
                const content = await fs.readFile("./deployments.json", "utf8");
                if (content.trim()) {
                    const deployments = JSON.parse(content);
                    let count = 0;
                    for (const slug in deployments) {
                        const item = deployments[slug];
                        await this.saveDeployment(slug, item);
                        count++;
                    }
                    if (count > 0) {
                        console.log(`[DB Migration] Migrated ${count} deployment(s) from deployments.json to PostgreSQL.`);
                    }
                }
            }

            // Migrate data/ai-reports.json if table is empty
            const reportCheck = await pool.query("SELECT COUNT(*) FROM ai_reports");
            const reportsPath = path.join(__dirname, "../data/ai-reports.json");
            if (parseInt(reportCheck.rows[0].count, 10) === 0 && await fs.pathExists(reportsPath)) {
                const content = await fs.readFile(reportsPath, "utf8");
                if (content.trim()) {
                    const reports = JSON.parse(content);
                    let count = 0;
                    if (Array.isArray(reports)) {
                        for (const report of reports) {
                            await this.saveAIReport(report);
                            count++;
                        }
                    }
                    if (count > 0) {
                        console.log(`[DB Migration] Migrated ${count} AI report(s) from ai-reports.json to PostgreSQL.`);
                    }
                }
            }
        } catch (migrationError) {
            console.warn("[DB Migration Warning]:", migrationError.message);
        }
    }

    _formatRow(row) {
        if (!row) return null;
        return {
            slug: row.slug,
            folderId: row.folder_id,
            entryFileId: row.entry_file_id,
            cssFileId: row.css_file_id,
            jsFileId: row.js_file_id,
            configFileId: row.config_file_id,
            accessToken: row.access_token,
            public: row.is_public,
            source: row.source || "gdrive",
            projectType: row.project_type || "auto",
            repoUrl: row.repo_url,
            branch: row.branch,
            buildCommand: row.build_command,
            outputDir: row.output_dir,
            localPath: row.local_path,
            entryHtmlPath: row.entry_html_path || "index.html",
            containerId: row.container_id,
            containerName: row.container_name,
            hostPort: row.host_port,
            containerPort: row.container_port,
            containerStatus: row.container_status || "running"
        };
    }

    async getDeployment(slug) {
        await this.initDb();
        const pool = this.getPool();
        const res = await pool.query("SELECT * FROM deployments WHERE slug = $1", [slug]);
        if (res.rows.length === 0) return null;
        return this._formatRow(res.rows[0]);
    }

    async getDeploymentByFolderId(folderId) {
        await this.initDb();
        const pool = this.getPool();
        const res = await pool.query("SELECT * FROM deployments WHERE folder_id = $1 LIMIT 1", [folderId]);
        if (res.rows.length === 0) return null;
        return this._formatRow(res.rows[0]);
    }

    async getAllDeployments() {
        await this.initDb();
        const pool = this.getPool();
        const res = await pool.query("SELECT * FROM deployments ORDER BY created_at DESC");
        const map = {};
        for (const row of res.rows) {
            map[row.slug] = this._formatRow(row);
        }
        return map;
    }

    async saveDeployment(slug, item) {
        await this.initDb();
        const pool = this.getPool();
        const query = `
            INSERT INTO deployments (
                slug, folder_id, entry_file_id, css_file_id, js_file_id, config_file_id, access_token, is_public,
                source, project_type, repo_url, branch, build_command, output_dir, local_path, entry_html_path,
                container_id, container_name, host_port, container_port, container_status, updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, CURRENT_TIMESTAMP)
            ON CONFLICT (slug) DO UPDATE SET
                folder_id = EXCLUDED.folder_id,
                entry_file_id = EXCLUDED.entry_file_id,
                css_file_id = EXCLUDED.css_file_id,
                js_file_id = EXCLUDED.js_file_id,
                config_file_id = EXCLUDED.config_file_id,
                access_token = EXCLUDED.access_token,
                is_public = EXCLUDED.is_public,
                source = EXCLUDED.source,
                project_type = EXCLUDED.project_type,
                repo_url = EXCLUDED.repo_url,
                branch = EXCLUDED.branch,
                build_command = EXCLUDED.build_command,
                output_dir = EXCLUDED.output_dir,
                local_path = EXCLUDED.local_path,
                entry_html_path = EXCLUDED.entry_html_path,
                container_id = EXCLUDED.container_id,
                container_name = EXCLUDED.container_name,
                host_port = EXCLUDED.host_port,
                container_port = EXCLUDED.container_port,
                container_status = EXCLUDED.container_status,
                updated_at = CURRENT_TIMESTAMP;
        `;
        await pool.query(query, [
            slug,
            item.folderId || slug,
            item.entryFileId || null,
            item.cssFileId || null,
            item.jsFileId || null,
            item.configFileId || null,
            item.accessToken || null,
            item.public !== false,
            item.source || "gdrive",
            item.projectType || "auto",
            item.repoUrl || null,
            item.branch || "main",
            item.buildCommand || null,
            item.outputDir || null,
            item.localPath || null,
            item.entryHtmlPath || "index.html",
            item.containerId || null,
            item.containerName || null,
            item.hostPort || null,
            item.containerPort || null,
            item.containerStatus || "running"
        ]);

        // Keep local deployments.json in sync for fallback
        try {
            let deployments = {};
            if (await fs.pathExists("./deployments.json")) {
                deployments = await fs.readJson("./deployments.json");
            }
            deployments[slug] = item;
            await fs.writeJson("./deployments.json", deployments, { spaces: 2 });
        } catch (e) {
            // Ignore file write errors
        }
    }

    async updateContainerStatus(slug, status) {
        await this.initDb();
        const pool = this.getPool();
        await pool.query("UPDATE deployments SET container_status = $1, updated_at = CURRENT_TIMESTAMP WHERE slug = $2", [status, slug]);
    }

    async deleteDeployment(slug) {
        await this.initDb();
        const pool = this.getPool();
        await pool.query("DELETE FROM deployments WHERE slug = $1", [slug]);
    }

    async saveAIReport(report) {
        await this.initDb();
        const pool = this.getPool();
        const query = `
            INSERT INTO ai_reports (folder_id, user_id, framework, confidence, readiness_score, status, report_data)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
        `;
        await pool.query(query, [
            report.folderId,
            report.userId || "anonymous",
            report.framework || "Unknown",
            report.confidence || "medium",
            report.readinessScore || 0,
            report.status || "needs_review",
            JSON.stringify(report)
        ]);
    }

    async getLatestAIReport(folderId) {
        await this.initDb();
        const pool = this.getPool();
        const res = await pool.query(
            "SELECT report_data FROM ai_reports WHERE folder_id = $1 ORDER BY created_at DESC LIMIT 1",
            [folderId]
        );
        if (res.rows.length === 0) return null;
        return res.rows[0].report_data;
    }
}

module.exports = new DBService();
