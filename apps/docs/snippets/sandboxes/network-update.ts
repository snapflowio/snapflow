import { Snapflow } from '@snapflow/sdk';

const SANDBOX_NAME = 'build-cache';
const ALLOWED_DOMAINS = ['pypi.org', 'files.pythonhosted.org'];

const snapflow = new Snapflow();

const updated = await snapflow.sandbox(SANDBOX_NAME).updateNetworkSettings({
	networkBlockAll: false,
	domainAllowList: ALLOWED_DOMAINS.join(','),
});
console.log(updated.networkBlockAll, updated.domainAllowList);
