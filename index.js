const { ZaloOA } = require('./dist/nodes/ZaloOA/ZaloOA.node.js');
const { ZaloOAWebhook } = require('./dist/nodes/ZaloOAWebhook/ZaloOAWebhook.node.js');
const { ZaloOAuth } = require('./dist/nodes/ZaloOAuth/ZaloOAuth.node.js');
const { ZaloTokenRefresh } = require('./dist/nodes/ZaloTokenRefresh/ZaloTokenRefresh.node.js');
const { ZaloOAApi } = require('./dist/credentials/ZaloOAApi.credentials.js');

module.exports = {
	nodes: {
		ZaloOA,
		ZaloOAWebhook,
		ZaloOAuth,
		ZaloTokenRefresh,
	},
	credentials: {
		ZaloOAApi,
	},
};
