import { GitProviderType, Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'storefront';
const REPOSITORY = 'acme/storefront';
const BRANCH = 'main';
const DEPLOY_TIMEOUT_SECONDS = 1200;

const snapflow = new Snapflow();

const providers = await snapflow.gitProviders.list();
const github = providers.find(
	(provider) => provider.type === GitProviderType.Github && provider.connected
);
if (!github) {
	throw new Error('Connect a GitHub provider in the dashboard first');
}

const environment = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME);
const storefront = await environment.services.createApplication(SERVICE_NAME);

await storefront.application.saveGitProviderSource(GitProviderType.Github, {
	gitProviderId: github.id,
	repository: REPOSITORY,
	branch: BRANCH,
});

const deployment = await storefront.deploy();
for await (const line of deployment.logs()) {
	console.log(line.text);
}
await deployment.wait({ timeout: DEPLOY_TIMEOUT_SECONDS });
