import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'staging';
const SUPPORT_EMAIL = 'support@example.com';
const PUBLIC_URL = 'https://staging.example.com';

const snapflow = new Snapflow();

const project = snapflow.project(PROJECT_NAME);
await project.variables.set('SUPPORT_EMAIL', SUPPORT_EMAIL);

const staging = project.environment(ENVIRONMENT_NAME);
await staging.variables.set('PUBLIC_URL', PUBLIC_URL);

console.log(await staging.variables.list());
