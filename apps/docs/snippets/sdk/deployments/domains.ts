import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const HOST = 'shop.example.com';
const CONTAINER_PORT = 8080;

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const domain = await web.domains.create(HOST, { port: CONTAINER_PORT });

for (const record of domain.verificationRecords) {
	console.log(record.type, record.name, record.value);
}

const { isValid, error } = await web.domain(domain.id).validate();
console.log(isValid, error);
