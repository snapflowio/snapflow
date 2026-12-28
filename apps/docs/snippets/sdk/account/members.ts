import { Snapflow } from '@snapflow/sdk';

const snapflow = new Snapflow();

const { items: members } = await snapflow.organization.members.list();
for (const member of members) {
	console.log(member.id, member.email, member.roles.join(', '));
}

const { items: roles } = await snapflow.organization.roles.list();
for (const role of roles) {
	console.log(role.name, role.kind);
}
