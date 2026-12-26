import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const HOST = 'old.example.com';

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const domains = await web.domains.list();
const domain = domains.find(({ host }) => host === HOST);
if (domain) {
	await web.domain(domain.id).delete();
}
