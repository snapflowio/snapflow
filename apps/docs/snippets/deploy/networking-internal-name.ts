import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'api';
const API_PORT = 8080;

const snapflow = new Snapflow();

const api = await snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME)
	.get();

console.log(`http://${api.appName}:${API_PORT}`);
