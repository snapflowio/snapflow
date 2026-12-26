import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const TAG_NAME = 'customer-facing';
const TAG_COLOR = '#7c3aed';

const snapflow = new Snapflow();

const tag = await snapflow.tags.create({ name: TAG_NAME, color: TAG_COLOR });

const shop = snapflow.project(PROJECT_NAME);
await shop.replaceTags({ tagIds: [tag.id] });

for (const { name, projectCount } of await snapflow.tags.list()) {
	console.log(name, projectCount);
}

await snapflow.tag(tag.id).delete();
