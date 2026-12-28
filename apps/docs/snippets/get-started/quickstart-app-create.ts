import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'hello-web';
const SERVICE_NAME = 'web';
const IMAGE = 'nginx:1.27';

const snapflow = new Snapflow();

const project = await snapflow.projects.create(PROJECT_NAME);
const production = project.environment('production');

const web = await production.services.createApplication(SERVICE_NAME);
await web.application.saveDockerSource({ dockerImage: IMAGE });

const { id } = await web.get();
console.log(`Created application ${SERVICE_NAME} (${id})`);
