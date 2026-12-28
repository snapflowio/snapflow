import { readFile } from 'node:fs/promises';
import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'landing';
const ZIP_PATH = 'landing.zip';
const BUILD_PATH = '/';
const DEPLOY_TIMEOUT_SECONDS = 1200;

const snapflow = new Snapflow();

const landing = await snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.services.createApplication(SERVICE_NAME);

const zip = new Blob([await readFile(ZIP_PATH)]);
await landing.application.uploadSource({ zip, buildPath: BUILD_PATH });

const deployment = await landing.deploy();
for await (const line of deployment.logs()) {
	console.log(line.text);
}
await deployment.wait({ timeout: DEPLOY_TIMEOUT_SECONDS });
