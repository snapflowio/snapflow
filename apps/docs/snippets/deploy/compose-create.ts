import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'storefront';
const DEPLOY_TIMEOUT_SECONDS = 600;
const COMPOSE_FILE = `services:
  web:
    image: nginx:1.27
    restart: unless-stopped
    depends_on:
      - cache
  cache:
    image: redis:8
    restart: unless-stopped
    volumes:
      - cache-data:/data

volumes:
  cache-data:
`;

const snapflow = new Snapflow();

const environment = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME);
const storefront = await environment.services.createCompose(SERVICE_NAME);
await storefront.compose.saveFile({ composeFile: COMPOSE_FILE });

const deployment = await storefront.deploy();
for await (const line of deployment.logs()) {
	console.log(`[${line.stream}] ${line.text}`);
}
await deployment.wait({ timeout: DEPLOY_TIMEOUT_SECONDS });
