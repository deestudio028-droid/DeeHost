const { exec } = require("child_process");
const path = require("path");
const fs = require("fs-extra");
const dbService = require("./dbService");
const dockerDeployService = require("./dockerDeployService");

class GitHubService {
    constructor() {
        this.reposBaseDir = path.join(__dirname, "../workspace/repos");
        this.deploymentsBaseDir = path.join(__dirname, "../workspace/deployments");
    }

    async ensureDirectories() {
        await fs.ensureDir(this.reposBaseDir);
        await fs.ensureDir(this.deploymentsBaseDir);
    }

    parseRepoUrl(repoUrl) {
        if (!repoUrl) throw new Error("Repository URL is required");

        let cleaned = repoUrl.trim().replace(/\/$/, "");
        if (cleaned.endsWith(".git")) {
            cleaned = cleaned.slice(0, -4);
        }

        const match = cleaned.match(/github\.com\/([^\/]+)\/([^\/]+)/i);
        if (!match) {
            throw new Error("Invalid GitHub repository URL. Format: https://github.com/owner/repo");
        }

        const owner = match[1];
        const repo = match[2];
        const slug = `github-${owner.toLowerCase()}-${repo.toLowerCase()}`;

        return { owner, repo, slug, cleanUrl: `https://github.com/${owner}/${repo}.git` };
    }

    async deployRepository({ repoUrl, branch = "main", customBuildCommand, customOutputDir, entryHtmlPath = "index.html", projectType = "auto" }) {
        await this.ensureDirectories();

        const { owner, repo, slug, cleanUrl } = this.parseRepoUrl(repoUrl);
        const repoDir = path.join(this.reposBaseDir, slug);
        const targetDeployDir = path.join(this.deploymentsBaseDir, slug);

        console.log(`[GitHub Engine] Starting deployment for ${cleanUrl} (branch: ${branch}, mode: ${projectType})`);

        // 1. Clone or pull repo
        await this._cloneOrPull(cleanUrl, branch, repoDir);

        // 2. Inspect project structure
        const inspection = await this._inspectProject(repoDir);
        const effectiveType = projectType === "auto" ? (inspection.isDynamicNode ? "dynamic_node" : "static") : projectType;

        // If explicitly or auto-detected as Dynamic Node Backend/Fullstack App -> Deploy via Container Engine
        if (effectiveType === "dynamic_node") {
            console.log(`[GitHub Engine] Dynamic Node.js Project detected! Launching as live containerized Web Service...`);
            const dockerResult = await dockerDeployService.deployDockerContainer({
                repoUrl,
                branch,
                entryHtmlPath
            });

            // Mark source as github with dynamic_node projectType
            await dbService.saveDeployment(slug, {
                ...dockerResult.deployment,
                slug,
                folderId: slug,
                source: "github",
                projectType: "dynamic_node",
                publicUrl: `http://localhost:3000/${slug}`
            });

            return {
                slug,
                projectType: "dynamic_node",
                hostPort: dockerResult.hostPort,
                containerId: dockerResult.containerId,
                publicUrl: `http://localhost:3000/${slug}`,
                directUrl: `http://localhost:${dockerResult.hostPort}`,
                framework: inspection.framework || "Dynamic Node.js Web Server",
                deployment: dockerResult.deployment
            };
        }

        // Static Frontend Deployment Flow
        const buildCommand = customBuildCommand || inspection.recommendedBuildCommand;
        const outputSubDir = customOutputDir || inspection.recommendedOutputDir;

        // 3. Run build steps if package.json has dependencies/scripts
        if (inspection.hasPackageJson) {
            console.log(`[GitHub Engine] Installing dependencies & building frontend static project...`);
            await this._execCmd("npm install --omit=dev --no-audit", repoDir);
            if (buildCommand && buildCommand !== "none") {
                await this._execCmd(buildCommand, repoDir);
            }
        }

        // 4. Locate & publish build files to targetDeployDir
        let sourceOutputDir = repoDir;
        if (outputSubDir && outputSubDir !== ".") {
            const candidate = path.join(repoDir, outputSubDir);
            if (await fs.pathExists(candidate)) {
                sourceOutputDir = candidate;
            }
        }

        await fs.emptyDir(targetDeployDir);
        await fs.copy(sourceOutputDir, targetDeployDir);

        // 5. Store static deployment metadata in PostgreSQL
        const deployment = {
            slug,
            folderId: slug,
            source: "github",
            projectType: "static",
            repoUrl: cleanUrl,
            branch,
            buildCommand,
            outputDir: outputSubDir,
            localPath: targetDeployDir,
            entryHtmlPath: entryHtmlPath || "index.html",
            public: true
        };

        await dbService.saveDeployment(slug, deployment);

        console.log(`[GitHub Engine] Successfully deployed static app ${slug} to ${targetDeployDir}`);

        return {
            slug,
            projectType: "static",
            publicUrl: `http://localhost:3000/${slug}`,
            framework: inspection.framework,
            deployment
        };
    }

    async _cloneOrPull(cleanUrl, branch, repoDir) {
        if (await fs.pathExists(path.join(repoDir, ".git"))) {
            console.log(`[GitHub Engine] Pulling latest changes in ${repoDir}`);
            try {
                await this._execCmd(`git fetch origin ${branch} && git reset --hard origin/${branch}`, repoDir);
                return;
            } catch (err) {
                console.warn(`[GitHub Pull Warning]: ${err.message}. Re-cloning...`);
                await fs.remove(repoDir);
            }
        }

        console.log(`[GitHub Engine] Cloning ${cleanUrl} into ${repoDir}`);
        await fs.remove(repoDir);
        await this._execCmd(`git clone --depth 1 --branch ${branch} "${cleanUrl}" "${repoDir}"`);
    }

    async _inspectProject(repoDir) {
        const hasPackageJson = await fs.pathExists(path.join(repoDir, "package.json"));
        const hasIndexHtml = await fs.pathExists(path.join(repoDir, "index.html"));
        const hasViteConfig = await fs.pathExists(path.join(repoDir, "vite.config.js")) || await fs.pathExists(path.join(repoDir, "vite.config.ts"));
        const hasServerJs = await fs.pathExists(path.join(repoDir, "server.js")) || await fs.pathExists(path.join(repoDir, "app.js"));

        let framework = "Static HTML";
        let recommendedBuildCommand = "none";
        let recommendedOutputDir = ".";
        let isDynamicNode = false;

        if (hasPackageJson) {
            try {
                const pkg = await fs.readJson(path.join(repoDir, "package.json"));
                const deps = { ...pkg.dependencies, ...pkg.devDependencies };

                const nodeBackendPkgs = ["express", "fastify", "koa", "nestjs", "@nestjs/core", "socket.io", "mongoose", "pg", "sequelize", "prisma", "cors", "dotenv"];
                const hasNodeBackendDep = nodeBackendPkgs.some(p => deps[p]);

                if (deps.react || deps.vue || hasViteConfig) {
                    framework = hasViteConfig ? "Vite Web App" : "React / Frontend App";
                    recommendedBuildCommand = pkg.scripts?.build ? "npm run build" : "npx vite build";
                    recommendedOutputDir = (await fs.pathExists(path.join(repoDir, "dist"))) ? "dist" : "dist";
                    isDynamicNode = false;
                } else if (hasNodeBackendDep || hasServerJs || pkg.main || pkg.scripts?.start) {
                    framework = "Dynamic Node.js Web Server";
                    recommendedBuildCommand = "npm start";
                    recommendedOutputDir = ".";
                    isDynamicNode = true;
                }
            } catch (e) {
                // Ignore parse errors
            }
        } else if (hasIndexHtml) {
            framework = "Static HTML";
        }

        return {
            hasPackageJson,
            hasIndexHtml,
            framework,
            recommendedBuildCommand,
            recommendedOutputDir,
            isDynamicNode
        };
    }

    _execCmd(command, cwd = process.cwd()) {
        return new Promise((resolve, reject) => {
            exec(command, { cwd, maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
                if (error) {
                    reject(new Error(`Command failed: ${command}\n${stderr || stdout}`));
                } else {
                    resolve(stdout);
                }
            });
        });
    }
}

module.exports = new GitHubService();
