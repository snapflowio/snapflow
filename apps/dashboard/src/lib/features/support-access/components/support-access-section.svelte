<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { SUPPORT_ACCESS_GRANT_HOURS } from '@snapflow/schemas/support-access/constants/support-access.constants';

const OWNER_REASON = 'Needs the Owner role';
const GRANT_DESCRIPTION =
	'Snapflow support can sign in as members of this organization until the access ends or you revoke it. The owners get an email each time support signs in.';
</script>

<script lang="ts">
import type { SupportAccessGrant } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	openSupportAccessGrantMutationOptions,
	revokeSupportAccessGrantMutationOptions,
	supportAccessGrantsQueryOptions,
} from '#lib/api/organizations/support-access.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import SupportAccessGrantList from './support-access-grant-list.svelte';
import SupportAccessGrantModal from './support-access-grant-modal.svelte';

interface SupportAccessSectionProps {
	owner: boolean;
}

let { owner }: SupportAccessSectionProps = $props();

const grantsQuery = createQuery(() => supportAccessGrantsQueryOptions());
const openGrant = createMutation(() => openSupportAccessGrantMutationOptions());
const revokeGrant = createMutation(() =>
	revokeSupportAccessGrantMutationOptions()
);

function grantAccess(): void {
	void modals.open(SupportAccessGrantModal, {
		title: 'Grant support access',
		description: GRANT_DESCRIPTION,
		submitLabel: 'Grant access',
		submit: ({ reason, durationHours }) =>
			openGrant.mutateAsync({ reason, durationHours }),
	});
}

function grantActions(grant: SupportAccessGrant) {
	return [
		{
			label: 'Revoke',
			destructive: true,
			visible: owner && grant.active && grant.kind === 'customer',
			onSelect: () => revokeGrant.mutate(grant),
		},
	];
}
</script>

<SectionCard title="Support access">
	<SettingsRow
		label="Grant support access"
		description={`Let Snapflow support sign in as members for up to ${SUPPORT_ACCESS_GRANT_HOURS.maximum} hours to look into a problem.`}
		disabledReason={owner ? undefined : OWNER_REASON}
	>
		<Chip
			variant="secondary"
			size="compact"
			disabled={!owner}
			onclick={grantAccess}
		>
			Grant access
		</Chip>
	</SettingsRow>
</SectionCard>

<QueryView
	query={grantsQuery}
	errorMessage="Couldn't load support access"
	pending={null}
>
	{#snippet children(grants)}
		{#if grants.length > 0}
			<SupportAccessGrantList {grants} actions={grantActions} />
		{/if}
	{/snippet}
</QueryView>
