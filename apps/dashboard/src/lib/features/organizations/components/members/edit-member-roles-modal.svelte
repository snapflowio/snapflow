<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const SAVE_FAILED = 'Could not save the roles';

interface EditMemberRolesModalProps {
	email: string;
	initialRoles: MemberRoles;
	onSave: (roles: MemberRoles) => Promise<unknown>;
}
</script>

<script lang="ts">
import type { OrganizationBaseRole } from '@snapflow/organization-access';
import type { MemberRoles } from '#lib/api/organizations/member-roles.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import MemberRoleFields from './member-role-fields.svelte';

let { email, initialRoles, onSave }: EditMemberRolesModalProps = $props();

const modal = useModal();
let baseRole = $derived<OrganizationBaseRole>(initialRoles.baseRole);
let additionalRoles = $derived<string[]>(initialRoles.additionalRoles);

modal.guard({
	dirty: () =>
		baseRole !== initialRoles.baseRole ||
		new Set(additionalRoles).symmetricDifference(
			new Set(initialRoles.additionalRoles)
		).size > 0,
});

async function submit(event: SubmitEvent): Promise<void> {
	event.preventDefault();
	let saved = false;
	await modal.run(async () => {
		await onSave({ baseRole, additionalRoles });
		saved = true;
	}, SAVE_FAILED);
	if (saved) modal.settle();
}
</script>

<ModalHeader>Edit roles</ModalHeader>
<form class="contents" onsubmit={submit}>
	<ModalBody>
		<p class="text-(--text-primary) text-sm">
			Roles for <strong class="font-medium">{email}</strong>
		</p>
		<MemberRoleFields
			bind:baseRole
			bind:additionalRoles
			disabled={modal.pending}
		/>
	</ModalBody>
	<ModalFooter>
		{#snippet primary()}
			<Chip loading={modal.pending} type="submit" variant="primary">Save</Chip>
		{/snippet}
	</ModalFooter>
</form>
