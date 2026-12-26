import { Image, Snapflow } from '@snapflow/sdk';

const SNAPSHOT_NAME = 'python-data-tools';
const PYTHON_VERSION = '3.13';
const PACKAGES = ['pandas==2.2.3', 'requests==2.32.3'];
const WORK_DIR = '/srv/app';

const snapflow = new Snapflow();

const image = Image.debianSlim(PYTHON_VERSION)
	.pipInstall(PACKAGES)
	.env({ PYTHONUNBUFFERED: '1' })
	.workdir(WORK_DIR);

const snapshot = await snapflow.snapshots.create(
	{ name: SNAPSHOT_NAME, image },
	{ onLogs: (line) => console.log(line) }
);
console.log(snapshot.id, snapshot.state);

await using sandbox = await snapflow.sandboxes.create({
	snapshot: SNAPSHOT_NAME,
});
const { exitCode } = await sandbox.process.exec('python -c "import pandas"');
console.log(exitCode);
