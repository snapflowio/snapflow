import { Snapflow } from '@snapflow/sdk';

const SEARCH = 'storefront';

const snapflow = new Snapflow();

for (const provider of await snapflow.gitProviders.list()) {
	console.log(provider.id, provider.type, provider.name, provider.connected);
	if (!provider.connected) continue;

	const repositories = await snapflow
		.gitProvider(provider.id)
		.repositories({ search: SEARCH });
	for (const repository of repositories.items) {
		console.log(`  ${repository.fullName} (${repository.defaultBranch})`);
	}
}
