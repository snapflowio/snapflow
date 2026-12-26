import { Snapflow } from '@snapflow/sdk';

const SECRET_NAME = 'stripe-api-key';
const ENV_NAME = 'STRIPE_API_KEY';
const CHECK_COMMAND = 'test -n "$STRIPE_API_KEY" && echo set';
const IMAGE = 'ubuntu:24.04';

const snapflow = new Snapflow();

const value = process.env.STRIPE_API_KEY;
if (!value) throw new Error('Set STRIPE_API_KEY first');

const created = await snapflow.secrets.create({ name: SECRET_NAME, value });
const secret = snapflow.secret(created.id);

await secret.versions.create({ value });
for await (const version of secret.versions.list()) {
	console.log(version.version, version.createdAt);
}

await using sandbox = await snapflow.sandboxes.create({
	image: IMAGE,
	secretEnv: [{ name: ENV_NAME, secretId: created.id }],
});
const { stdout } = await sandbox.process.exec(CHECK_COMMAND);
console.log(stdout);
