import { Snapflow } from '@snapflow/sdk';

const IMAGE = 'ubuntu:24.04';
const COMMAND = 'uname -sr';

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create({ image: IMAGE });

const { exitCode, stdout } = await sandbox.process.exec(COMMAND);
console.log(exitCode, stdout);
