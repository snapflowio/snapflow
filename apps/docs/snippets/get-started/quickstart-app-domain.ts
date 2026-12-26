import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'hello-web';
const SERVICE_NAME = 'web';
const CONTAINER_PORT = 80;

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment('production')
	.service(SERVICE_NAME);

const { host } = await web.domains.generate();
await web.domains.create(host, { port: CONTAINER_PORT });

console.log(`https://${host}`);
