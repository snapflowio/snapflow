import { Snapflow } from '@snapflow/sdk';

const KEY_NAME = 'acme-git';
const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'billing';
const REPOSITORY_URL = 'git@git.example.com:acme/billing.git';
const BRANCH = 'main';

const snapflow = new Snapflow();

const key = await snapflow.sshKeys.create({ name: KEY_NAME });
console.log(key.publicKey);

const billing = await snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.services.createApplication(SERVICE_NAME);

await billing.application.saveGitSource({
	url: REPOSITORY_URL,
	branch: BRANCH,
	sshKeyId: key.id,
});
