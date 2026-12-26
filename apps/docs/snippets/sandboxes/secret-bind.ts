import { Snapflow } from '@snapflow/sdk';

const SANDBOX_NAME = 'agent-runner';
const SECRET_ID = '0f6c2d4e-8a1b-4c3d-9e5f-7a8b9c0d1e2f';
const ENVIRONMENT_NAME = 'OPENAI_API_KEY';

const snapflow = new Snapflow();
const sandbox = snapflow.sandbox(SANDBOX_NAME);

await sandbox.stop();
const current = await sandbox.secretBindings.get();
const saved = await sandbox.secretBindings.replace(current, {
	bindings: [
		...current.bindings.map(({ name, secretId, version }) => ({
			name,
			secretId,
			version,
		})),
		{ name: ENVIRONMENT_NAME, secretId: SECRET_ID },
	],
});
console.log(saved.bindings.map(({ name, version }) => `${name}@${version}`));

await sandbox.start();
