import { Snapflow } from '@snapflow/sdk';

const REGISTRY_NAME = 'GitHub packages';
const REGISTRY_URL = 'ghcr.io';
const REGISTRY_USERNAME = 'shop-bot';
const IMAGE_PREFIX = 'example';

const snapflow = new Snapflow();

const password = process.env.REGISTRY_TOKEN;
if (!password) throw new Error('Set REGISTRY_TOKEN first');

const credentials = {
	registryName: REGISTRY_NAME,
	registryUrl: REGISTRY_URL,
	username: REGISTRY_USERNAME,
	password,
	registryType: 'cloud',
	imagePrefix: IMAGE_PREFIX,
} as const;

await snapflow.registries.test(credentials);
const registry = await snapflow.registries.create(credentials);

for (const item of await snapflow.registries.list()) {
	console.log(item.id, item.registryName);
}

await snapflow.registry(registry.id).test();
