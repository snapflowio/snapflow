import { Snapflow } from '@snapflow/sdk';

const EMAIL = 'ada@example.com';

const snapflow = new Snapflow();

const { items: members } = await snapflow.organization.members.list();
const member = members.find(({ email }) => email === EMAIL);

if (member) {
	await snapflow.organization.member(member.id).remove();
}
