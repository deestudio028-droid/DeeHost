const express = require("express");
const router = express.Router();

const fs = require("fs-extra");
const axios = require("axios");


// ======================================
// LOAD DEPLOYMENTS
// ======================================

async function loadDeployments() {

    if (!(await fs.pathExists("./deployments.json"))) {
        return {};
    }

    return await fs.readJson("./deployments.json");
}


// ======================================
// DOWNLOAD FILE FROM GOOGLE DRIVE
// ======================================

async function getFileContent(fileId) {

    const url =
        `https://drive.google.com/uc?export=download&id=${fileId}`;

    const response = await axios.get(url, {
        responseType: "arraybuffer"
    });

    return response.data;
}


// ======================================
// WEBSITE ROUTE
// ======================================

router.get("/:slug", async (req, res) => {

    try {

        const slug = req.params.slug;

        const deployments = await loadDeployments();

        const project = deployments[slug];

        if (!project) {
            return res.send("Project not found");
        }

        // Download HTML
        const htmlBuffer =
            await getFileContent(
                project.entryFileId
            );

        let html =
            htmlBuffer.toString();

        // Inject CSS
        if (project.cssFileId) {

            html = html.replace(
                "</head>",
                `
                <link 
                    rel="stylesheet"
                    href="/assets/${slug}/style.css"
                >
                </head>
                `
            );
        }

        // Inject JS
        if (project.jsFileId) {

            html = html.replace(
                "</body>",
                `
                <script 
                    src="/assets/${slug}/script.js">
                </script>

                </body>
                `
            );
        }

        res.send(html);

    } catch (error) {

        console.log(error);

        res.send("Site Error");
    }
});


// ======================================
// ASSET ROUTE
// ======================================

router.get(
    "/assets/:slug/:fileName",
    async (req, res) => {

        try {

            const slug =
                req.params.slug;

            const fileName =
                req.params.fileName;

            const deployments =
                await loadDeployments();

            const project =
                deployments[slug];

            if (!project) {
                return res.send(
                    "Project not found"
                );
            }

            let fileId = null;

            // CSS
            if (
                fileName.endsWith(".css")
            ) {
                fileId =
                    project.cssFileId;

                res.setHeader(
                    "Content-Type",
                    "text/css"
                );
            }

            // JS
            if (
                fileName.endsWith(".js")
            ) {
                fileId =
                    project.jsFileId;

                res.setHeader(
                    "Content-Type",
                    "application/javascript"
                );
            }

            if (!fileId) {
                return res.send(
                    "Asset not found"
                );
            }

            const content =
                await getFileContent(
                    fileId
                );

            res.send(content);

        } catch (error) {

            console.log(error);

            res.send("Asset Error");
        }
    }
);

module.exports = router;