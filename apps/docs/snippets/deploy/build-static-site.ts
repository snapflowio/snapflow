import { BuildType, Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'storefront';
const PUBLISH_DIRECTORY = 'dist';

const snapflow = new Snapflow();

const storefront = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

await storefront.application.saveBuild({
	buildType: BuildType.Nixpacks,
	dockerfile: null,
	dockerContextPath: null,
	dockerBuildStage: null,
	publishDirectory: PUBLISH_DIRECTORY,
	isStaticSpa: true,
	cleanCache: false,
});
