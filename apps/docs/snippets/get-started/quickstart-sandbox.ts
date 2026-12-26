import { Snapflow } from '@snapflow/sdk';

const IMAGE = 'ubuntu:24.04';
const CREATE_TIMEOUT_SECONDS = 300;
const COMMAND = 'uname -s';
const FILE_PATH = '/tmp/greeting.txt';
const GREETING = 'Hello from Snapflow';

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create(
	{ image: IMAGE },
	{ timeout: CREATE_TIMEOUT_SECONDS }
);

const { id } = await sandbox.get();
console.log(`Created sandbox ${id}`);

const { exitCode, stdout } = await sandbox.process.exec(COMMAND);
console.log(`Exit code ${exitCode}: ${stdout.trim()}`);

await sandbox.fs.uploadFile(Buffer.from(GREETING), FILE_PATH);
const contents = await sandbox.fs.downloadFile(FILE_PATH);
console.log(contents.toString());
