import { Snapflow } from '@snapflow/sdk';

const SANDBOX_NAME = 'build-runner';
const EXPIRES_IN_MINUTES = 60;

const snapflow = new Snapflow();
const sandbox = snapflow.sandbox(SANDBOX_NAME);

const access = await sandbox.sshGrants.create({
	expiresInMinutes: EXPIRES_IN_MINUTES,
});
console.log(access.sshCommand, access.expiresAt);

for (const grant of await sandbox.sshGrants.list()) {
	console.log(grant.id, grant.expiresAt);
}

await sandbox.sshGrant(access.id).revoke();
