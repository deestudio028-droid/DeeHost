const { exec } = require("child_process");
const path = require("path");
const fs = require("fs-extra");
const net = require("net");
const Docker = require("dockerode");
const yaml = require("js-yaml");
const dbService = require("./dbService");

const DOCKER_RAW_PATH = process.env.DOCKER_PATH || "C:/Users/ADMIN/AppData/Local/Programs/DockerDesktop/resources/bin/docker.exe";
const DOCKER_CMD = DOCKER_RAW_PATH.startsWith('"') ? DOCKER_RAW_PATH : `"${DOCKER_RAW_PATH}"`;

class DockerDeployService {
    constructor() {
        this.buildsBaseDir = path.join(__dirname, "../workspace/docker-builds");
        this.dockerCmd = DOCKER_CMD;

        // Initialize Dockerode SDK (uses Windows named pipe or Unix socket)
        this.docker = process.platform === "win32"
            ? new Docker({ socketPath: "//./pipe/docker_engine" })
            : new Docker();
    }

    async ensureDirectories() {
        await fs.ensureDir(this.buildsBaseDir);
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
        const slug = `docker-${owner.toLowerCase()}-${repo.toLowerCase()}`;

        return { owner, repo, slug, cleanUrl: `https://github.com/${owner}/${repo}.git` };
    }

    async findAvailablePort(startPort = 8080) {
        // Collect all host ports currently bound by active Docker containers
        let dockerUsedPorts = new Set();
        try {
            const containers = await this.docker.listContainers({ all: true });
            for (const c of containers) {
                if (c.Ports && Array.isArray(c.Ports)) {
                    for (const p of c.Ports) {
                        if (p.PublicPort) {
                            dockerUsedPorts.add(parseInt(p.PublicPort, 10));
                        }
                    }
                }
            }
        } catch (e) {}

        let port = startPort;
        while (port < 9000) {
            if (dockerUsedPorts.has(port)) {
                port++;
                continue;
            }

            const isFree = await new Promise((resolve) => {
                const server = net.createServer();
                server.once("error", () => resolve(false));
                server.once("listening", () => {
                    server.close(() => resolve(true));
                });
                server.listen(port, "0.0.0.0");
            });

            if (isFree) return port;
            port++;
        }
        throw new Error("No free port available between 8080 and 9000");
    }

    async _scanDockerfiles(dir, rootDir = dir) {
        let results = [];
        let entries = [];
        try {
            entries = await fs.readdir(dir, { withFileTypes: true });
        } catch (e) {
            return results;
        }

        for (const entry of entries) {
            const fullPath = path.join(dir, entry.name);
            const relPath = path.relative(rootDir, fullPath).replace(/\\/g, "/");

            if (entry.isDirectory()) {
                if (["node_modules", ".git", "dist", "build", ".next", "vendor", "tmp", ".cache"].includes(entry.name.toLowerCase())) {
                    continue;
                }
                const subResults = await this._scanDockerfiles(fullPath, rootDir);
                results = results.concat(subResults);
            } else if (entry.isFile()) {
                const lowerName = entry.name.toLowerCase();
                if (lowerName === "dockerfile" || lowerName.startsWith("dockerfile.")) {
                    const content = await fs.readFile(fullPath, "utf-8");
                    const exposeMatch = content.match(/EXPOSE\s+(\d+)/i);
                    const containerPort = exposeMatch ? parseInt(exposeMatch[1], 10) : 3000;

                    let serviceName = "main";
                    if (relPath.includes("/")) {
                        serviceName = relPath.split("/")[0];
                    } else if (entry.name.includes(".")) {
                        serviceName = entry.name.split(".")[1];
                    }

                    results.push({
                        serviceName,
                        relPath,
                        fullPath,
                        contextDir: path.dirname(fullPath),
                        containerPort,
                        framework: `${serviceName.toUpperCase()} Container`
                    });
                }
            }
        }
        return results;
    }

    async deployDockerContainer({ repoUrl, branch = "main", customPort, envVars = {} }) {
        await this.ensureDirectories();

        const { owner, repo, slug, cleanUrl } = this.parseRepoUrl(repoUrl);
        const buildDir = path.join(this.buildsBaseDir, slug);

        console.log(`[Docker Engine] Deploying ${cleanUrl} (branch: ${branch})`);

        // 1. Clone repository
        await this._cloneOrPull(cleanUrl, branch, buildDir);

        // 2. Check if docker-compose.yml or docker-compose.yaml exists in repo root
        const hasComposeYml = await fs.pathExists(path.join(buildDir, "docker-compose.yml"));
        const hasComposeYaml = await fs.pathExists(path.join(buildDir, "docker-compose.yaml"));

        if (hasComposeYml || hasComposeYaml) {
            return await this.deployDockerCompose({ buildDir, slug, cleanUrl, branch, customPort, envVars });
        }

        // 3. Fallback to Dockerfile scanner if no docker-compose is found
        const services = await this._scanDockerfiles(buildDir);
        if (services.length === 0) {
            throw new Error("No docker-compose.yml or Dockerfile found anywhere in repository. Please add a docker-compose.yml or Dockerfile to your repository.");
        }

        console.log(`[Dockerode Auto-Scanner] Found ${services.length} Dockerfile service(s):`, services.map(s => `${s.serviceName} (${s.relPath})`));

        const deployedServices = [];
        let currentStartPort = customPort ? parseInt(customPort, 10) : 8080;

        for (const s of services) {
            const isMulti = services.length > 1;
            const serviceSlug = isMulti ? `${slug}-${s.serviceName.toLowerCase()}` : slug;
            const containerName = `deehost-ctn-${serviceSlug}`;
            const imageName = `deehost-img-${serviceSlug}`;

            // Allocate host port for this service
            const hostPort = await this.findAvailablePort(currentStartPort);
            currentStartPort = hostPort + 1;

            // Remove existing container if running via Dockerode SDK
            try {
                const existingContainer = this.docker.getContainer(containerName);
                await existingContainer.remove({ force: true });
                console.log(`[Dockerode SDK] Removed existing container ${containerName}`);
            } catch (e) {
                // Container does not exist, ignore
            }

            // Build Docker image specifying relative Dockerfile path & subfolder build context
            const relContextDir = path.dirname(s.relPath).replace(/\\/g, "/");
            const buildContext = (!relContextDir || relContextDir === ".") ? "." : `"${relContextDir}"`;
            console.log(`[Dockerode SDK] Building image ${imageName} using ${s.relPath} (context: ${buildContext})...`);
            await this._execCmd(`${this.dockerCmd} build -f "${s.relPath}" -t ${imageName} ${buildContext}`, buildDir);

            // Prepare environment variables
            const envList = [];
            if (envVars && typeof envVars === "object") {
                for (const [key, value] of Object.entries(envVars)) {
                    envList.push(`${key}=${value}`);
                }
            }

            // Create & Start container via Dockerode SDK
            console.log(`[Dockerode SDK] Creating container ${containerName} (${s.serviceName}) on port ${hostPort}:${s.containerPort}...`);
            const container = await this.docker.createContainer({
                Image: imageName,
                name: containerName,
                ExposedPorts: {
                    [`${s.containerPort}/tcp`]: {}
                },
                HostConfig: {
                    PortBindings: {
                        [`${s.containerPort}/tcp`]: [{ HostPort: `${hostPort}` }]
                    },
                    RestartPolicy: { Name: "unless-stopped" }
                },
                Env: envList
            });

            await container.start();
            const containerId = container.id.substring(0, 12);
            console.log(`[Dockerode SDK] Container ${containerName} started cleanly with ID ${containerId}`);

            // Save deployment details in PostgreSQL
            const deployment = {
                slug: serviceSlug,
                folderId: serviceSlug,
                source: "docker",
                repoUrl: cleanUrl,
                branch,
                localPath: buildDir,
                containerId,
                containerName,
                hostPort,
                containerPort: s.containerPort,
                containerStatus: "running",
                public: true
            };

            await dbService.saveDeployment(serviceSlug, deployment);

            deployedServices.push({
                slug: serviceSlug,
                serviceName: s.serviceName,
                dockerfilePath: s.relPath,
                containerId,
                containerName,
                hostPort,
                containerPort: s.containerPort,
                publicUrl: `http://localhost:${hostPort}`,
                framework: s.framework,
                deployment
            });
        }

        const first = deployedServices[0];
        return {
            slug: first.slug,
            servicesCount: deployedServices.length,
            services: deployedServices,
            publicUrl: first.publicUrl,
            hostPort: first.hostPort,
            containerId: first.containerId,
            containerName: first.containerName,
            framework: first.framework,
            deployment: first.deployment
        };
    }

    async deployDockerCompose({ buildDir, slug, cleanUrl, branch, customPort, envVars = {} }) {
        const composeFileName = (await fs.pathExists(path.join(buildDir, "docker-compose.yml")))
            ? "docker-compose.yml"
            : "docker-compose.yaml";

        console.log(`[Docker Compose Engine] Found ${composeFileName} in repository root for ${slug}`);

        const rawYaml = await fs.readFile(path.join(buildDir, composeFileName), "utf-8");
        let doc = {};
        try {
            doc = yaml.load(rawYaml) || {};
        } catch (e) {
            console.warn("[Docker Compose Engine] YAML parse warning:", e.message);
        }

        // Remove obsolete 'version' attribute to silence Docker Compose warnings
        if (doc && doc.version) {
            delete doc.version;
        }

        const services = doc.services || {};
        const serviceNames = Object.keys(services);

        let currentStartPort = customPort ? parseInt(customPort, 10) : 8080;
        const deployedServices = [];

        for (const serviceName of serviceNames) {
            const s = services[serviceName] || {};
            let containerPort = 3000;

            if (Array.isArray(s.ports) && s.ports.length > 0) {
                const pStr = String(s.ports[0]);
                const parts = pStr.split(":");
                containerPort = parseInt(parts[parts.length - 1], 10) || 3000;
            } else if (Array.isArray(s.expose) && s.expose.length > 0) {
                containerPort = parseInt(s.expose[0], 10) || 3000;
            }

            const hostPort = await this.findAvailablePort(currentStartPort);
            currentStartPort = hostPort + 1;

            // Replace service ports with strictly bound unique free host port
            s.ports = [`${hostPort}:${containerPort}`];

            const serviceSlug = serviceNames.length > 1 ? `${slug}-${serviceName.toLowerCase()}` : slug;
            const containerName = `deehost-cmp-${serviceSlug}`;

            deployedServices.push({
                serviceName,
                serviceSlug,
                containerName,
                hostPort,
                containerPort,
                publicUrl: `http://localhost:${hostPort}`,
                framework: `Docker Compose (${serviceName})`
            });
        }

        // Write dedicated standalone compose file docker-compose.deehost.yml
        const deehostYaml = yaml.dump(doc);
        const deehostComposePath = path.join(buildDir, "docker-compose.deehost.yml");
        await fs.writeFile(deehostComposePath, deehostYaml, "utf-8");

        // Clean up legacy override file if present
        const overridePath = path.join(buildDir, "docker-compose.override.yml");
        if (await fs.pathExists(overridePath)) {
            await fs.remove(overridePath);
        }

        console.log(`[Docker Compose Engine] Generated standalone docker-compose.deehost.yml with ports:`, deployedServices.map(d => `${d.serviceName}:${d.hostPort}`));

        const projectName = `deehost-cmp-${slug}`;

        // Down previous compose project if running
        try {
            await this._execCmd(`${this.dockerCmd} compose -f docker-compose.deehost.yml -p ${projectName} down -v --remove-orphans`, buildDir);
        } catch (e) {}

        // Up compose project with build using custom compose file
        console.log(`[Docker Compose Engine] Building & starting compose project ${projectName}...`);
        await this._execCmd(`${this.dockerCmd} compose -f docker-compose.deehost.yml -p ${projectName} up -d --build`, buildDir);

        // Save deployed compose services into PostgreSQL
        for (const d of deployedServices) {
            const deployment = {
                slug: d.serviceSlug,
                folderId: slug,
                source: "docker-compose",
                repoUrl: cleanUrl,
                branch,
                localPath: buildDir,
                containerName: d.containerName,
                hostPort: d.hostPort,
                containerPort: d.containerPort,
                containerStatus: "running",
                public: true
            };
            await dbService.saveDeployment(d.serviceSlug, deployment);
            d.deployment = deployment;
        }

        const first = deployedServices[0] || {
            slug,
            publicUrl: `http://localhost:8080`,
            hostPort: 8080
        };

        return {
            slug: first.serviceSlug || slug,
            isCompose: true,
            servicesCount: deployedServices.length,
            services: deployedServices,
            publicUrl: first.publicUrl,
            hostPort: first.hostPort,
            deployment: first.deployment
        };
    }

    async stopContainer(slug) {
        const deployment = await dbService.getDeployment(slug);
        if (!deployment) throw new Error("Deployment not found");

        if (deployment.source === "docker-compose" || (deployment.containerName && deployment.containerName.startsWith("deehost-cmp-"))) {
            const rootSlug = deployment.folderId || slug;
            const projectName = `deehost-cmp-${rootSlug}`;
            const buildDir = deployment.localPath;
            const composeFile = (await fs.pathExists(path.join(buildDir, "docker-compose.deehost.yml"))) ? "docker-compose.deehost.yml" : "docker-compose.yml";
            await this._execCmd(`${this.dockerCmd} compose -f ${composeFile} -p ${projectName} stop`, buildDir);
        } else if (deployment.containerName) {
            const container = this.docker.getContainer(deployment.containerName);
            await container.stop();
        }
        await dbService.updateContainerStatus(slug, "stopped");
        console.log(`[Docker Engine] Stopped container/compose ${slug}`);
        return { success: true, status: "stopped" };
    }

    async startContainer(slug) {
        const deployment = await dbService.getDeployment(slug);
        if (!deployment) throw new Error("Deployment not found");

        if (deployment.source === "docker-compose" || (deployment.containerName && deployment.containerName.startsWith("deehost-cmp-"))) {
            const rootSlug = deployment.folderId || slug;
            const projectName = `deehost-cmp-${rootSlug}`;
            const buildDir = deployment.localPath;
            const composeFile = (await fs.pathExists(path.join(buildDir, "docker-compose.deehost.yml"))) ? "docker-compose.deehost.yml" : "docker-compose.yml";
            await this._execCmd(`${this.dockerCmd} compose -f ${composeFile} -p ${projectName} start`, buildDir);
        } else if (deployment.containerName) {
            const container = this.docker.getContainer(deployment.containerName);
            await container.start();
        }
        await dbService.updateContainerStatus(slug, "running");
        console.log(`[Docker Engine] Started container/compose ${slug}`);
        return { success: true, status: "running" };
    }

    async getContainerLogs(slug) {
        const deployment = await dbService.getDeployment(slug);
        if (!deployment) throw new Error("Deployment not found");

        if (deployment.source === "docker-compose" || (deployment.containerName && deployment.containerName.startsWith("deehost-cmp-"))) {
            const rootSlug = deployment.folderId || slug;
            const projectName = `deehost-cmp-${rootSlug}`;
            const buildDir = deployment.localPath;
            const composeFile = (await fs.pathExists(path.join(buildDir, "docker-compose.deehost.yml"))) ? "docker-compose.deehost.yml" : "docker-compose.yml";
            const logs = await this._execCmd(`${this.dockerCmd} compose -f ${composeFile} -p ${projectName} logs --tail=100`, buildDir);
            return { slug, logs: logs.trim() || "No logs available" };
        }

        if (deployment.containerName) {
            const container = this.docker.getContainer(deployment.containerName);
            const logBuffer = await container.logs({
                stdout: true,
                stderr: true,
                tail: 100
            });
            const cleanLogs = logBuffer.toString("utf8").replace(/[\u0000-\u0008]/g, "").trim();
            return { slug, logs: cleanLogs || "No logs available" };
        }

        return { slug, logs: "No logs available" };
    }

    async removeContainer(slug) {
        const deployment = await dbService.getDeployment(slug);
        if (deployment) {
            if (deployment.source === "docker-compose" || (deployment.containerName && deployment.containerName.startsWith("deehost-cmp-"))) {
                const rootSlug = deployment.folderId || slug;
                const projectName = `deehost-cmp-${rootSlug}`;
                const buildDir = deployment.localPath;
                const composeFile = (await fs.pathExists(path.join(buildDir, "docker-compose.deehost.yml"))) ? "docker-compose.deehost.yml" : "docker-compose.yml";
                try {
                    await this._execCmd(`${this.dockerCmd} compose -f ${composeFile} -p ${projectName} down -v --remove-orphans`, buildDir);
                } catch (e) {}
            } else if (deployment.containerName) {
                try {
                    const container = this.docker.getContainer(deployment.containerName);
                    await container.remove({ force: true });
                } catch (e) {}

                try {
                    const image = this.docker.getImage(`deehost-img-${slug}`);
                    await image.remove({ force: true });
                } catch (e) {}
            }
        }
        await dbService.deleteDeployment(slug);
        return { success: true };
    }

    async _cloneOrPull(cleanUrl, branch, buildDir) {
        if (await fs.pathExists(path.join(buildDir, ".git"))) {
            try {
                await this._execCmd(`git fetch origin ${branch} && git reset --hard origin/${branch}`, buildDir);
                return;
            } catch (err) {
                await fs.remove(buildDir);
            }
        }
        await fs.remove(buildDir);
        await this._execCmd(`git clone --depth 1 --branch ${branch} "${cleanUrl}" "${buildDir}"`);
    }

    _execCmd(command, cwd = process.cwd()) {
        const dockerBinDir = path.dirname(DOCKER_RAW_PATH);
        const env = {
            ...process.env,
            PATH: `${dockerBinDir};${process.env.PATH || ""}`
        };

        return new Promise((resolve, reject) => {
            exec(command, { cwd, env, maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
                if (error) {
                    reject(new Error(`Command failed: ${command}\n${stderr || stdout}`));
                } else {
                    resolve(stdout || stderr);
                }
            });
        });
    }
}

module.exports = new DockerDeployService();
