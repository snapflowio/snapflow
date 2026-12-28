import { Snapflow } from '@snapflow/sdk';

const PAGE_SIZE = 20;

const snapflow = new Snapflow();

const page = await snapflow.projects.list({ limit: PAGE_SIZE });

for (const project of page.items) {
	console.log(project.name, project.serviceCount);
}
console.log(page.hasNextPage(), page.nextCursor);
