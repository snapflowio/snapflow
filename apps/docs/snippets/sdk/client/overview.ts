import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const SANDBOX_NAME = 'build-runner';

const snapflow = new Snapflow();

const me = await snapflow.users.me();
console.log(me.email);

for await (const project of snapflow.projects.list()) {
	console.log(project.name, project.environmentCount);
}

const shop = await snapflow.project(PROJECT_NAME).get();
console.log(shop.id, shop.environments.length);

const sandbox = await snapflow.sandbox(SANDBOX_NAME).get();
console.log(sandbox.state);
