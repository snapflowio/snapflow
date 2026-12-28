import { Snapflow } from '@snapflow/sdk';

const EMAIL = 'ada@example.com';
const ROLES = ['member', 'viewer'];

const snapflow = new Snapflow();

const { items: members } = await snapflow.organization.members.list();
const member = members.find(({ email }) => email === EMAIL);

if (member) {
	const updated = await snapflow.organization.member(member.id).setRoles(ROLES);
	console.log(updated.roles);
}
