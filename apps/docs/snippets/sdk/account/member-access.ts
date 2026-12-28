import { Snapflow } from '@snapflow/sdk';

const MEMBER_ID = '00000000-0000-4000-8000-000000000000';
const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'staging';

const snapflow = new Snapflow();

const shop = snapflow.project(PROJECT_NAME);
const projectId = await shop.id();
const stagingId = await shop.environment(ENVIRONMENT_NAME).id();

const member = snapflow.organization.member(MEMBER_ID);
await member.replaceAccess({
	projects: [{ projectId, environmentIds: [stagingId], serviceIds: null }],
});

const { unrestricted, projects } = await member.access();
console.log(unrestricted, projects.length);
