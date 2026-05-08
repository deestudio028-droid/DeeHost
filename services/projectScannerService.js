const { getDrive } = require("./googleDriveService");

class ProjectScannerService {
    /**
     * Scan Google Drive folder and return project metadata
     */
    async scanProject(folderId, req) {
        try {
            const drive = await getDrive(req);

            // Fetch all files in folder
            let allFiles = [];
            let pageToken = null;

            do {
                const response = await drive.files.list({
                    q: `'${folderId}' in parents and trashed = false`,
                    fields: "files(id, name, mimeType)",
                    pageSize: 100,
                    pageToken
                });

                allFiles = allFiles.concat(response.data.files || []);
                pageToken = response.data.nextPageToken;
            } while (pageToken);

            // Extract file names
            const fileNames = allFiles.map(f => f.name);

            // Detect important files
            const importantFiles = {
                hasPackageJson: fileNames.includes("package.json"),
                hasViteConfig: fileNames.includes("vite.config.js"),
                hasNextConfig: fileNames.includes("next.config.js"),
                hasReadme: fileNames.some(f => 
                    f.toLowerCase().startsWith("readme")
                ),
                hasIndexHtml: fileNames.includes("index.html"),
                hasRequirementsTxt: fileNames.includes("requirements.txt"),
                hasTsConfig: fileNames.includes("tsconfig.json"),
                hasBabelConfig: fileNames.includes(".babelrc")
            };

            // Detect important files to read
            const filesToRead = [];
            for (const file of allFiles) {
                if (["package.json", "README.md", "vite.config.js", "next.config.js", "requirements.txt"].includes(file.name)) {
                    filesToRead.push({ id: file.id, name: file.name });
                }
            }

            // Read file contents
            const fileContents = {};
            for (const file of filesToRead) {
                try {
                    const content = await this._readFile(drive, file.id);
                    fileContents[file.name] = content;
                } catch (e) {
                    fileContents[file.name] = "";
                }
            }

            return {
                folderId,
                fileCount: allFiles.length,
                files: fileNames,
                importantFiles,
                fileContents
            };

        } catch (error) {
            console.error("[Scanner Error]:", error.message);
            throw error;
        }
    }

    /**
     * Read file content from Google Drive
     */
    async _readFile(drive, fileId) {
        try {
            const response = await drive.files.get({
                fileId,
                alt: "media"
            }, { responseType: "text" });

            return response.data || "";
        } catch (error) {
            return "";
        }
    }
}

module.exports = new ProjectScannerService();
