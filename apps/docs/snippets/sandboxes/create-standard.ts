import { Snapflow, WorkloadMode } from '@snapflow/sdk';

const SANDBOX_NAME = 'build-cache';
const IMAGE = 'ubuntu:24.04';
const RESOURCES = { cpu: 2, memory: 4, disk: 20 };
const AUTO_STOP_MINUTES = 60;
const LABELS = { team: 'platform' };
const ENV_VARS = { NODE_ENV: 'development' };
const CREATE_TIMEOUT_SECONDS = 300;

const snapflow = new Snapflow();

const sandbox = await snapflow.sandboxes.create(
	{
		name: SANDBOX_NAME,
		mode: WorkloadMode.Standard,
		image: IMAGE,
		resources: RESOURCES,
		autoStopInterval: AUTO_STOP_MINUTES,
		labels: LABELS,
		envVars: ENV_VARS,
	},
	{ timeout: CREATE_TIMEOUT_SECONDS }
);

const { id, state } = await sandbox.get();
console.log(id, state);
