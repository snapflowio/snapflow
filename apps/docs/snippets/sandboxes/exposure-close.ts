import { Snapflow } from '@snapflow/sdk';

const SANDBOX_NAME = 'build-cache';
const PORT = 8000;

const snapflow = new Snapflow();
const sandbox = snapflow.sandbox(SANDBOX_NAME);

for (const exposure of await sandbox.exposures.list()) {
	if (exposure.targetPort === PORT) {
		await sandbox.exposure(exposure.id).delete();
	}
}
