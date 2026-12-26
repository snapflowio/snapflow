import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const COMMAND = 'node';
const ARGUMENTS = ['dist/server.js', '--port', '3000'];

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

await web.application.update({ command: COMMAND, args: ARGUMENTS });

await web.reload();
