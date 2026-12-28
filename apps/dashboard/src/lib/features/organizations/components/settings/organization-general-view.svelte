<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const READ_ONLY_REASON = 'Needs the Admin or Owner role';
const PERSONAL_REASON = "Personal organizations can't be renamed";
const PERSONAL_DELETE_REASON = "Personal organizations can't be deleted";
const DELETE_REASON = 'Needs the Owner role';
const EXPORT_REASON = 'Needs the Owner role';
const DELETE_FAILED = 'Could not delete the organization';
</script>

<script lang="ts">
import { createMutation, useQueryClient } from '@tanstack/svelte-query';
import { watch } from 'runed';
import { organizationExportMutationOptions } from '#lib/api/data-export.ts';
import { organizationDeletionBlockersQueryOptions } from '#lib/api/deletion-blockers.ts';
import {
	deleteOrganizationMutationOptions,
	organizationIdentityMutationOptions,
} from '#lib/api/organizations/settings.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import { saveDiscardActions } from '#lib/components/page/header-actions.ts';
import { DeletionCheck } from '#lib/components/settings/deletion-check.svelte.ts';
import SettingsPage from '#lib/components/settings/settings-page.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipCopyInput from '#lib/components/ui/chip/chip-copy-input.svelte';
import {
	ConfirmTone,
	confirm,
	confirmDetails,
} from '#lib/components/ui/modal/confirm.ts';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';
import { API_BASE_PATH } from '#lib/config/service-paths.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import { OrganizationIdentityDraft } from '#lib/features/organizations/state/organization-identity-draft.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import SupportAccessSection from '#lib/features/support-access/components/support-access-section.svelte';
import { Path } from '#lib/routing/paths.ts';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { page } from '$app/state';
import OrganizationDeletionDetails from './organization-deletion-details.svelte';
import OrganizationIdentitySection from './organization-identity-section.svelte';

const auth = getAuth();
const queryClient = useQueryClient();
const permission = getOrganizationPermission();
const identityMutation = createMutation(() =>
	organizationIdentityMutationOptions()
);
const removeMutation = createMutation(() => ({
	...deleteOrganizationMutationOptions(),
	onSuccess: async () => {
		await auth.openPersonalOrganization();
		toast.success('Organization deleted');
		await goto(resolve(Path.HOME));
	},
}));
const exportData = createMutation(() => organizationExportMutationOptions());
const draft = new OrganizationIdentityDraft();

const organization = $derived(auth.activeOrganization);
const organizationName = $derived(organization?.name ?? '');
const organizationSlug = $derived(organization?.slug ?? '');
const personal = $derived(organization?.personal === true);
const editable = $derived(
	permission.can({ organization: ['update'] }) && !personal
);
const canDelete = $derived(
	permission.can({ organization: ['delete'] }) && !personal
);
const deleteDisabledReason = $derived.by(() => {
	if (personal) return PERSONAL_DELETE_REASON;
	return canDelete ? undefined : DELETE_REASON;
});
const owner = $derived(permission.can({ organization: ['delete'] }));
const saving = $derived(identityMutation.isPending);
const apiEndpoint = $derived(new URL(API_BASE_PATH, page.url.origin).href);

watch(
	() =>
		[auth.activeOrganizationId, organizationName, organizationSlug] as const,
	([, name, slug]) => draft.reset({ name, slug })
);

function save(): void {
	if (!organization || saving) return;
	const data = draft.validate();
	if (!data) return;
	identityMutation.mutate(
		{ data, organizationId: organization.id },
		{ onSuccess: () => draft.reset(data) }
	);
}

function openDelete(): void {
	if (!organization) return;
	const check = new DeletionCheck(
		queryClient.query(organizationDeletionBlockersQueryOptions())
	);
	void confirm({
		title: 'Delete organization',
		text: [
			'Every member loses access. ',
			{ text: "This can't be undone.", error: true },
		],
		details: confirmDetails(OrganizationDeletionDetails, {
			organization,
			check,
		}),
		confirmLabel: 'Delete organization',
		tone: ConfirmTone.Danger,
		friction: { typeName: organization.name },
		disabledReason: () => check.blockedReason,
		action: () => removeMutation.mutateAsync(),
		failure: DELETE_FAILED,
	});
}
</script>

<SettingsPage
	title="General"
	description="Name, identifiers and data of this organization."
	dirty={draft.dirty}
	onDiscard={draft.discard}
	actions={editable
		? saveDiscardActions({
				dirty: draft.dirty,
				saving,
				onSave: save,
				onDiscard: draft.discard,
			})
		: []}
>
	{#if organization}
		<OrganizationIdentitySection
			{draft}
			{editable}
			{organization}
			{saving}
			readOnlyReason={personal ? PERSONAL_REASON : READ_ONLY_REASON}
		/>

		<SectionCard title="Reference">
			<SettingsRow layout="split" label="Organization ID">
				{#snippet control(id)}
					<ChipCopyInput
						{id}
						value={organization.id}
						copyLabel="Copy organization ID"
						class="w-full font-mono"
					/>
				{/snippet}
			</SettingsRow>
			<SettingsRow layout="split" label="API endpoint">
				{#snippet control(id)}
					<ChipCopyInput
						{id}
						value={apiEndpoint}
						copyLabel="Copy API endpoint"
						class="w-full font-mono"
					/>
				{/snippet}
			</SettingsRow>
		</SectionCard>

		<SectionCard title="Data">
			<SettingsRow
				label="Download data"
				description="A JSON file with this organization's members, resources and settings."
				disabledReason={owner ? undefined : EXPORT_REASON}
			>
				<Chip
					variant="secondary"
					size="compact"
					loading={exportData.isPending}
					disabled={!owner}
					aria-label="Download data"
					onclick={() => exportData.mutate()}
				>
					Download
				</Chip>
			</SettingsRow>
		</SectionCard>

		<SupportAccessSection {owner} />

		<SectionCard>
			<SettingsRow
				label="Delete organization"
				description="Permanently deletes this organization and everything in it. Every member loses access."
				disabledReason={deleteDisabledReason}
			>
				<Chip
					variant="destructive-secondary"
					size="compact"
					disabled={!canDelete || removeMutation.isPending}
					aria-label="Delete organization"
					onclick={openDelete}
				>
					Delete
				</Chip>
			</SettingsRow>
		</SectionCard>
	{/if}
</SettingsPage>
