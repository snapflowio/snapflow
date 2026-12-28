import { Snapflow } from '@snapflow/sdk';

const SECRET_NAME = 'openai-api-key';
const SECRET_DESCRIPTION = 'Key for the model API';
const SOURCE_VARIABLE = 'OPENAI_API_KEY';
const ENVIRONMENT_NAME = 'OPENAI_API_KEY';
const IMAGE = 'python:3.12-slim-bookworm';

const value = process.env[SOURCE_VARIABLE];
if (!value) {
	throw new Error(`Set ${SOURCE_VARIABLE} before running this sample`);
}

const snapflow = new Snapflow();

const secret = await snapflow.secrets.create({
	name: SECRET_NAME,
	description: SECRET_DESCRIPTION,
	value,
});
console.log(secret.id, secret.currentVersion);

await using sandbox = await snapflow.sandboxes.create({
	image: IMAGE,
	secretEnv: [{ name: ENVIRONMENT_NAME, secretId: secret.id }],
});
const { exitCode } = await sandbox.process.exec(
	`printenv ${ENVIRONMENT_NAME} > /dev/null`
);
console.log(exitCode);
