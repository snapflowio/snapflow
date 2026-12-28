import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const IMAGE = 'nginx:1.27';
const CONTAINER_PORT = 80;
const WAIT_TIMEOUT_SECONDS = 600;

const snapflow = new Snapflow();

const production = snapflow.project(PROJECT_NAME).environment(ENVIRONMENT_NAME);

const web = await production.services.createApplication(SERVICE_NAME);
await web.application.saveDockerSource({ dockerImage: IMAGE });

const { host } = await web.domains.generate();
await web.domains.create(host, { port: CONTAINER_PORT });

const deployment = await web.deploy();
await deployment.wait({ timeout: WAIT_TIMEOUT_SECONDS });

const { name, runtimeState } = await web.get();
console.log(name, runtimeState);

for (const domain of await web.domains.list()) {
	console.log(domain.host);
}

await web.delete();
