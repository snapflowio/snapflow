import { Snapflow } from '@snapflow/sdk';

const EMAIL = 'ada@example.com';
const ROLES = ['member', 'developer'];

const snapflow = new Snapflow();

const invitation = await snapflow.organization.invitations.create(EMAIL, ROLES);
console.log(invitation.id, invitation.expiresAt);

const { items: pending } = await snapflow.organization.invitations.list();
console.log(pending.length);

await snapflow.organization.invitation(invitation.id).cancel();
