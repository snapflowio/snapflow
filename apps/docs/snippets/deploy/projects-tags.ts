import { Snapflow } from '@snapflow/sdk';

const TAG_NAME = 'customer-facing';
const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';

const snapflow = new Snapflow();

const tag = await snapflow.tags.create({ name: TAG_NAME });

const project = snapflow.project(PROJECT_NAME);
await project.replaceTags({ tagIds: [tag.id] });
await project
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME)
	.replaceTags({ tagIds: [tag.id] });
