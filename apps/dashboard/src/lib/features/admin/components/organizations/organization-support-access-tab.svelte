<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const EMERGENCY_DESCRIPTION =
	'Use emergency access only for abuse, legal orders or security incidents. A second admin must approve it. The owners get a notice when it ends, unless a legal order forbids it.';
</script>

<script lang="ts">
import type {
	AdminOrganization,
	SupportAccessGrant,
} from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	adminSupportAccessGrantsQueryOptions,
	approveEmergencySupportAccessMutationOptions,
	requestEmergencySupportAccessMutationOptions,
	revokeEmergencySupportAccessMutationOptions,
} from '#lib/api/admin/support-access.ts';
import QueryFeedbackState from '#lib/components/feedback/query-feedback-state.svelte';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { adminLoadErrorMessage } from '#lib/features/admin/lib/admin-load-error.ts';
import { OrganizationPage } from '#lib/features/admin/lib/organization-navigation.ts';
import SupportAccessGrantList from '#lib/features/support-access/components/support-access-grant-list.svelte';
import SupportAccessGrantModal from '#lib/features/support-access/components/support-access-grant-modal.svelte';
import {
	SupportAccessGrantStatus,
	supportAccessGrantStatus,
} from '#lib/features/support-access/lib/support-access-grant.ts';
import OrganizationPageFrame from './organization-page-frame.svelte';

let { organization }: { organization: AdminOrganization } = $props();

const grantsQuery = createQuery(() =>
	adminSupportAccessGrantsQueryOptions(organization.id)
);
const requestAccess = createMutation(() =>
	requestEmergencySupportAccessMutationOptions(organization.id)
);
const approveAccess = createMutation(() =>
	approveEmergencySupportAccessMutationOptions(organization.id)
);
const revokeAccess = createMutation(() =>
	revokeEmergencySupportAccessMutationOptions(organization.id)
);

const actions = $derived([
	{
		id: 'request-emergency-access',
		label: 'Request emergency access',
		kind: 'primary' as const,
		onSelect: openRequest,
	},
]);

function openRequest(): void {
	void modals.open(SupportAccessGrantModal, {
		title: 'Request emergency access',
		description: EMERGENCY_DESCRIPTION,
		submitLabel: 'Request access',
		emergency: true,
		submit: (request) => requestAccess.mutateAsync(request),
	});
}

function grantActions(grant: SupportAccessGrant) {
	const status = supportAccessGrantStatus(grant);
	const emergency = grant.kind === 'emergency';
	return [
		{
			label: 'Approve',
			visible: emergency && status === SupportAccessGrantStatus.Pending,
			onSelect: () => approveAccess.mutate(grant),
		},
		{
			label: 'Revoke',
			destructive: true,
			visible:
				emergency &&
				(status === SupportAccessGrantStatus.Pending ||
					status === SupportAccessGrantStatus.Active),
			onSelect: () => revokeAccess.mutate(grant),
		},
	];
}
</script>

<OrganizationPageFrame
	page={OrganizationPage.SupportAccess}
	{organization}
	{actions}
	query={grantsQuery}
>
	{#if grantsQuery.data}
		<SupportAccessGrantList grants={grantsQuery.data} actions={grantActions} />
	{:else}
		<QueryFeedbackState
			errorMessage={adminLoadErrorMessage(grantsQuery.error, 'support access')}
			loadingMessage="Loading support access"
			query={grantsQuery}
		/>
	{/if}
</OrganizationPageFrame>
