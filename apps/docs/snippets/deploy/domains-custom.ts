import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const HOST = 'app.example.com';
const CONTAINER_PORT = 3000;

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const domain = await web.domains.create(HOST, { port: CONTAINER_PORT });

for (const record of domain.verificationRecords) {
	console.log(record.type, record.name, record.value);
}
