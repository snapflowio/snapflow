import { Snapflow } from '@snapflow/sdk';

const snapflow = new Snapflow();

for await (const project of snapflow.projects.list()) {
	console.log(project.name);
}
