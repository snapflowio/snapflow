import { setTimeout as sleep } from 'node:timers/promises';
import { ProxyProtocol, Snapflow } from '@snapflow/sdk';

const SANDBOX_ID = '<sandbox ID>';
const EXPOSURE_NAME = 'postgres';
const TARGET_PORT = 5432;
const IDLE_TIMEOUT_SECONDS = 300;
const CONNECTION_LIMIT = 100;
const POLL_MILLISECONDS = 2000;

const snapflow = new Snapflow();
const sandbox = snapflow.sandbox(SANDBOX_ID);

const { id } = await sandbox.exposures.create({
	name: EXPOSURE_NAME,
	targetPort: TARGET_PORT,
	policy: {
		protocol: 'tcp',
		proxyProtocol: ProxyProtocol.Disabled,
		idleTimeoutSeconds: IDLE_TIMEOUT_SECONDS,
		connectionLimit: CONNECTION_LIMIT,
	},
});

let exposure = await sandbox.exposure(id).get();
while (exposure.observedState === 'pending') {
	await sleep(POLL_MILLISECONDS);
	exposure = await sandbox.exposure(id).get();
}

console.log(exposure.observedState, exposure.endpoint, exposure.lastError);
