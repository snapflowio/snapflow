import { Image, Snapflow } from '@snapflow/sdk';

const SNAPSHOT_NAME = 'data-tools';
const PYTHON_VERSION = '3.12';
const PACKAGES = ['numpy', 'pandas'];
const SETUP_COMMANDS = [
	'apt-get update',
	'apt-get install -y --no-install-recommends git',
];
const ENVIRONMENT = { PYTHONUNBUFFERED: '1' };
const WORK_DIRECTORY = '/workspace';

const snapflow = new Snapflow();

const image = Image.debianSlim(PYTHON_VERSION)
	.pipInstall(PACKAGES)
	.runCommands(...SETUP_COMMANDS)
	.env(ENVIRONMENT)
	.workdir(WORK_DIRECTORY);

const snapshot = await snapflow.snapshots.create(
	{ name: SNAPSHOT_NAME, image },
	{ onLogs: (line) => console.log(line) }
);
console.log(snapshot.name, snapshot.state);
