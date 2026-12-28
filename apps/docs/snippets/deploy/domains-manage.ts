import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const OLD_HOST = 'old.example.com';

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const domains = await web.domains.list();
for (const { host, enabled, verificationState } of domains) {
	console.log(host, enabled, verificationState);
}

const old = domains.find(({ host }) => host === OLD_HOST);
if (old) {
	await web.domain(old.id).update({ enabled: false });
}
