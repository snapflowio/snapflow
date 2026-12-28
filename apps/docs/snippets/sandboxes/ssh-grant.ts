import { Snapflow } from '@snapflow/sdk';

const SANDBOX_NAME = 'build-cache';
const EXPIRES_IN_MINUTES = 60;

const snapflow = new Snapflow();

const access = await snapflow
	.sandbox(SANDBOX_NAME)
	.sshGrants.create({ expiresInMinutes: EXPIRES_IN_MINUTES });

console.log(access.id, access.expiresAt);
console.log(access.sshCommand);
console.log(access.hostPublicKey);
