import { Snapflow } from '@snapflow/sdk';

const EMAIL = 'ada@example.com';

const snapflow = new Snapflow();

const { items: pending } = await snapflow.organization.invitations.list();
const invitation = pending.find(({ email }) => email === EMAIL);

if (invitation) {
	await snapflow.organization.invitation(invitation.id).resend();
}
