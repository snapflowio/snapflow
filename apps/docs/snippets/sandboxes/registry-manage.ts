import { Snapflow } from '@snapflow/sdk';

const REGISTRY_ID = '5b1e9c2a-3d4f-4a6b-8c7d-9e0f1a2b3c4d';
const TOKEN_VARIABLE = 'GHCR_TOKEN';

const password = process.env[TOKEN_VARIABLE];
if (!password) {
	throw new Error(`Set ${TOKEN_VARIABLE} first`);
}

const snapflow = new Snapflow();

for (const registry of await snapflow.registries.list()) {
	console.log(registry.id, registry.registryName, registry.registryUrl);
}

const registry = snapflow.registry(REGISTRY_ID);
await registry.update({ password });
await registry.test();
