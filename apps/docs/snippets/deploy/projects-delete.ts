import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop-copy';

const snapflow = new Snapflow();

const project = snapflow.project(PROJECT_NAME);
const { environments } = await project.get();

for (const { name } of environments) {
	const environment = project.environment(name);
	for await (const { id } of environment.services.list()) {
		await snapflow.service(id).delete();
	}
}

await project.delete();
console.log(`Deleted project ${PROJECT_NAME}`);
