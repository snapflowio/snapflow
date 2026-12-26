import { Snapflow } from '@snapflow/sdk';

const TAG_NAME = 'frontend';
const TAG_COLOR = '#3b82f6';
const SERVICE_ID = '00000000-0000-4000-8000-000000000000';

const snapflow = new Snapflow();

const tag = await snapflow.tags.create({ name: TAG_NAME, color: TAG_COLOR });

await snapflow.service(SERVICE_ID).replaceTags({ tagIds: [tag.id] });
