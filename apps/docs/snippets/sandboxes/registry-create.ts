import { Snapflow } from '@snapflow/sdk';

const REGISTRY_NAME = 'GitHub packages';
const REGISTRY_HOST = 'ghcr.io';
const USERNAME_VARIABLE = 'GHCR_USERNAME';
const TOKEN_VARIABLE = 'GHCR_TOKEN';
const PRIVATE_IMAGE = 'ghcr.io/example-org/agent-base:1.4.0';

const username = process.env[USERNAME_VARIABLE];
const password = process.env[TOKEN_VARIABLE];
if (!username || !password) {
	throw new Error(`Set ${USERNAME_VARIABLE} and ${TOKEN_VARIABLE} first`);
}

const snapflow = new Snapflow();

const login = {
	registryName: REGISTRY_NAME,
	registryUrl: REGISTRY_HOST,
	username,
	password,
	registryType: 'cloud',
} as const;

await snapflow.registries.test(login);
const registry = await snapflow.registries.create(login);
console.log(registry.id);

await using sandbox = await snapflow.sandboxes.create({ image: PRIVATE_IMAGE });
console.log(await sandbox.id());
