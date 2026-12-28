import { GuestCapability, Snapflow, WorkloadMode } from '@snapflow/sdk';

const SANDBOX_NAME = 'desktop-agent';
const IMAGE = 'ubuntu:24.04';
const CREATE_TIMEOUT_SECONDS = 300;

const snapflow = new Snapflow();

const sandbox = await snapflow.sandboxes.create(
	{
		name: SANDBOX_NAME,
		mode: WorkloadMode.Standard,
		image: IMAGE,
		capabilities: [GuestCapability.Desktop],
	},
	{ timeout: CREATE_TIMEOUT_SECONDS }
);

const { capabilities } = await sandbox.get();
console.log(capabilities);
