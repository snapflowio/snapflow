import { Snapflow } from '@snapflow/sdk';

const SANDBOX_NAME = 'build-cache';

const snapflow = new Snapflow();
const sandbox = snapflow.sandbox(SANDBOX_NAME);

for (const grant of await sandbox.sshGrants.list()) {
	console.log(grant.id, grant.expiresAt);
	await sandbox.sshGrant(grant.id).revoke();
}
