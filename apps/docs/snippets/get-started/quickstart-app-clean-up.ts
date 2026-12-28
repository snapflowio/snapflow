import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'hello-web';
const SERVICE_NAME = 'web';

const snapflow = new Snapflow();

const project = snapflow.project(PROJECT_NAME);

await project.environment('production').service(SERVICE_NAME).delete();
await project.delete();

console.log(`Deleted project ${PROJECT_NAME}`);
