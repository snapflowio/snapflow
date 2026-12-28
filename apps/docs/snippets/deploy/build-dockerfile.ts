import { BuildType, Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const DOCKERFILE_PATH = 'docker/Dockerfile';
const BUILD_STAGE = 'production';

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

await web.application.saveBuild({
	buildType: BuildType.Dockerfile,
	dockerfile: DOCKERFILE_PATH,
	dockerContextPath: null,
	dockerBuildStage: BUILD_STAGE,
	publishDirectory: null,
	isStaticSpa: false,
	cleanCache: false,
});

const deployment = await web.deploy();
console.log(deployment.id);
