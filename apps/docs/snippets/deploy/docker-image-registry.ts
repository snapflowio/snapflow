import { Snapflow } from '@snapflow/sdk';

const REGISTRY_NAME = 'github-packages';
const REGISTRY_URL = 'ghcr.io';
const REGISTRY_USERNAME = 'acme-deploy';

const password = process.env.REGISTRY_TOKEN;
if (!password) {
	throw new Error('Set REGISTRY_TOKEN to a token that can read your images');
}

const snapflow = new Snapflow();

const registry = await snapflow.registries.create({
	registryName: REGISTRY_NAME,
	registryType: 'cloud',
	registryUrl: REGISTRY_URL,
	username: REGISTRY_USERNAME,
	password,
});
console.log(`Saved registry ${registry.registryName} (${registry.id})`);
