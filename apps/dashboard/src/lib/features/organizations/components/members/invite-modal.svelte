<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import {
	DEFAULT_INVITATION_ROLE,
	type OrganizationBaseRole,
} from '@snapflow/organization-access';
import {
	type MemberRoles,
	splitMemberRoles,
} from '#lib/api/organizations/member-roles.ts';

const DEFAULT_ROLES = splitMemberRoles(DEFAULT_INVITATION_ROLE);
const MAX_LISTED_FAILURE_REASONS = 3;
const INVITE_FAILED = 'Invitations not sent';
const FAILURE_VARIANT = 'error';

interface InviteFailure {
	email: string;
	error: string;
}

function inviteFailureMessage(
	failures: readonly InviteFailure[],
	attempted: number
): string {
	if (failures.length === 1) return failures[0]?.error ?? '';
	const headline =
		failures.length >= attempted
			? `None of the ${failures.length} invitations could be sent.`
			: `${failures.length} of ${attempted} invitations could not be sent.`;
	const reasons = [...new Set(failures.map((failure) => failure.error))];
	const listed = reasons.slice(0, MAX_LISTED_FAILURE_REASONS);
	const remaining = reasons.length - listed.length;
	return [headline, ...listed, remaining > 0 ? `And ${remaining} more.` : null]
		.filter(Boolean)
		.join(' ');
}

interface InviteModalProps {
	canInvite: boolean;
	onInvite: (input: { email: string; roles: MemberRoles }) => Promise<unknown>;
}
</script>

<script lang="ts">
import { settleEach } from '#lib/api/client/settle-each.ts';
import { userErrorMessage } from '#lib/api/errors/api-error-details.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import { pluralize } from '#lib/utils/text.ts';
import EmailsInput from './emails-input.svelte';
import MemberRoleFields from './member-role-fields.svelte';

let { canInvite, onInvite }: InviteModalProps = $props();

const emailsId = $props.id();
const auth = getAuth();
const modal = useModal();

let emails = $state<string[]>([]);
let draft = $state('');
let baseRole = $state<OrganizationBaseRole>(DEFAULT_ROLES.baseRole);
let additionalRoles = $state<string[]>(DEFAULT_ROLES.additionalRoles);
let submitting = $state(false);
const empty = $derived(emails.length === 0 && draft.trim() === '');

modal.guard({
	pending: () => submitting,
	dirty: () => !empty,
});

function validateEmail(email: string): string | null {
	const own = auth.user?.email?.toLowerCase();
	return own && own === email ? 'You cannot invite yourself' : null;
}

async function send(): Promise<void> {
	if (submitting || emails.length === 0 || !canInvite) return;
	modal.clearFailure();
	submitting = true;
	const attempted = [...emails];
	const roles: MemberRoles = { baseRole, additionalRoles };
	const { failed, succeeded } = await settleEach(attempted, (email) =>
		onInvite({ email, roles })
	);
	submitting = false;
	const failures = failed.map(({ item, error }) => ({
		email: item,
		error: userErrorMessage(error),
	}));
	if (failures.length > 0) {
		emails = failures.map((result) => result.email);
		modal.fail({
			message: INVITE_FAILED,
			description: inviteFailureMessage(failures, attempted.length),
			variant: FAILURE_VARIANT,
		});
		return;
	}
	modal.settle();
	toast.success(`${pluralize(succeeded.length, 'invite')} sent`);
}
</script>

<ModalHeader>Invite members</ModalHeader>
<ModalBody>
	<ModalField label="Emails" for={emailsId}>
		<EmailsInput
			id={emailsId}
			label="Emails"
			value={emails}
			bind:draft
			onChange={(next) => {
				emails = next;
				modal.clearFailure();
			}}
			validate={validateEmail}
			placeholder={canInvite
				? 'Enter emails'
				: 'Only administrators can invite new teammates'}
			disabled={submitting || !canInvite}
		/>
	</ModalField>
	<MemberRoleFields
		bind:baseRole
		bind:additionalRoles
		disabled={submitting || !canInvite}
	/>
</ModalBody>
<ModalFooter>
	{#snippet primary()}
		<Chip
			loading={submitting}
			variant="primary"
			disabled={!canInvite || empty}
			onclick={() => void send()}
		>
			Send invites
		</Chip>
	{/snippet}
</ModalFooter>
