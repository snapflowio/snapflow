import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const LOG_LEVEL_KEY = 'LOG_LEVEL';
const LOG_LEVEL = 'info';
const OLD_KEY = 'LEGACY_MODE';

const snapflow = new Snapflow();

const production = snapflow.project(PROJECT_NAME).environment(ENVIRONMENT_NAME);

await production.variables.set(LOG_LEVEL_KEY, LOG_LEVEL);
await production.variables.delete(OLD_KEY);

console.log(await production.variables.get(LOG_LEVEL_KEY));
console.log(await production.variables.list());
