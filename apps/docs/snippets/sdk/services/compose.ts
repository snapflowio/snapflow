import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'staging';
const SERVICE_NAME = 'cache';
const WAIT_TIMEOUT_SECONDS = 600;
const COMPOSE_FILE = `services:
  redis:
    image: redis:7.4
`;

const snapflow = new Snapflow();

const staging = snapflow.project(PROJECT_NAME).environment(ENVIRONMENT_NAME);

const cache = await staging.services.createCompose(SERVICE_NAME);
await cache.compose.saveFile({ composeFile: COMPOSE_FILE });

const deployment = await cache.deploy();
await deployment.wait({ timeout: WAIT_TIMEOUT_SECONDS });

const { services } = await cache.compose.services();
console.log(services);

await cache.delete({ deleteVolumes: 'true' });
