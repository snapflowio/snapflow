import { Snapflow } from '@snapflow/sdk';

const SECRET_ID = '0f6c2d4e-8a1b-4c3d-9e5f-7a8b9c0d1e2f';
const SANDBOX_NAME = 'agent-runner';
const SOURCE_VARIABLE = 'NEW_OPENAI_API_KEY';

const value = process.env[SOURCE_VARIABLE];
if (!value) {
	throw new Error(`Set ${SOURCE_VARIABLE} before running this sample`);
}

const snapflow = new Snapflow();
const secret = snapflow.secret(SECRET_ID);

const previous = await secret.get();
const created = await secret.versions.create({ value });
console.log(created.version);

const sandbox = snapflow.sandbox(SANDBOX_NAME);
await sandbox.stop();
const bound = await sandbox.secretBindings.get();
await sandbox.secretBindings.replace(bound, {
	bindings: bound.bindings.map(({ name, secretId, version }) =>
		secretId === SECRET_ID ? { name, secretId } : { name, secretId, version }
	),
});
await sandbox.start();

const current = await secret.get();
await secret.version(previous.currentVersion).revoke(current);

for await (const version of secret.versions.list()) {
	console.log(version.version, version.revokedAt);
}
