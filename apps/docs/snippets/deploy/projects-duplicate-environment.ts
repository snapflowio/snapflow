import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const SOURCE_ENVIRONMENT_NAME = 'staging';
const NEW_ENVIRONMENT_NAME = 'qa';

const snapflow = new Snapflow();

const qa = await snapflow
	.project(PROJECT_NAME)
	.environment(SOURCE_ENVIRONMENT_NAME)
	.duplicate(NEW_ENVIRONMENT_NAME);

const { name, env } = await qa.get();
console.log(name, env);
