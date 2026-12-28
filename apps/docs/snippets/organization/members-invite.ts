import { Snapflow } from '@snapflow/sdk';

const EMAIL = 'ada@example.com';
const ROLES = ['member', 'developer'];

const snapflow = new Snapflow();

const invitation = await snapflow.organization.invitations.create(EMAIL, ROLES);
console.log(invitation.id, invitation.expiresAt);
