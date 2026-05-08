const { google } = require("googleapis");

async function getDrive(req) {

    const oauth2Client = new google.auth.OAuth2();

    oauth2Client.setCredentials({
        access_token: req.user.accessToken
    });

    return google.drive({
        version: "v3",
        auth: oauth2Client
    });
}

module.exports = {
    getDrive
};