import { Snapflow } from '@snapflow/sdk';

const IMAGE = 'python:3.12-slim-bookworm';
const ALLOWED_DOMAINS = ['pypi.org', 'files.pythonhosted.org'];
const EGRESS_BANDWIDTH_BPS = 50_000_000;
const COMMAND = 'pip install --quiet requests';

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create({
	image: IMAGE,
	domainAllowList: ALLOWED_DOMAINS.join(','),
	egressBandwidthBps: EGRESS_BANDWIDTH_BPS,
});

const { exitCode } = await sandbox.process.exec(COMMAND);
console.log(exitCode);

await sandbox.updateNetworkSettings({ networkBlockAll: true });
