import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'inference';
const GPUS = 1;
const COMPOSE_FILE = `
services:
  ollama:
    image: ollama/ollama
    deploy:
      resources:
        reservations:
          devices:
            - driver: nvidia
              count: 1
              capabilities: [gpu]
`;

const snapflow = new Snapflow();

const inference = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

await inference.compose.saveFile({ composeFile: COMPOSE_FILE });
await inference.compose.update({ gpu: GPUS });

const deployment = await inference.deploy();
console.log(deployment.id);
