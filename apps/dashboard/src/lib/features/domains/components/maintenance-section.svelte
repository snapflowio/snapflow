<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ServiceMaintenance } from '@snapflow/api-client';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

interface MaintenanceSectionProps {
	detail: ServiceDetail;
	canWrite: boolean;
}
</script>

<script lang="ts">
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	saveServiceMaintenanceMutationOptions,
	serviceMaintenanceQueryOptions,
} from '#lib/api/services/maintenance.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import QueryFeedbackState from '#lib/components/feedback/query-feedback-state.svelte';
import RefreshNotice from '#lib/components/feedback/refresh-notice.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import Switch from '#lib/components/ui/switch.svelte';
import MaintenancePageModal from '#lib/features/domains/components/maintenance-page-modal.svelte';

let { detail, canWrite }: MaintenanceSectionProps = $props();

const query = createQuery(() =>
	serviceMaintenanceQueryOptions(detail.serviceId)
);
const save = createMutation(() =>
	saveServiceMaintenanceMutationOptions(detail.serviceId)
);

function setEnabled(enabled: boolean): void {
	if (save.isPending) return;
	if (!enabled) {
		save.mutate({ enabled });
		return;
	}
	void confirm({
		title: 'Show the maintenance page',
		text: `Visitors of every domain of ${detail.service.name} see the maintenance page instead of the service. The service itself is not stopped.`,
		confirmLabel: 'Show page',
		action: () => save.mutateAsync({ enabled: true }),
	});
}

function resetPage(): void {
	void confirm({
		title: 'Use the default page',
		text: [
			'Visitors see the plain page again. ',
			{ text: 'Your own HTML is deleted.', error: true },
		],
		confirmLabel: 'Delete HTML',
		tone: ConfirmTone.Danger,
		action: () => save.mutateAsync({ html: null }),
	});
}

function editPage(maintenance: ServiceMaintenance): void {
	void modals.open(
		MaintenancePageModal,
		{ maintenance, onSave: save.mutateAsync },
		{ size: ModalSize.Sheet }
	);
}
</script>

{#if query.data}
	{const maintenance = $derived(query.data)}
	{#snippet accessory()}
		{#if maintenance.enabled}
			<Badge size="sm" variant="warning">Visitors see it now</Badge>
		{/if}
	{/snippet}
	<SectionCard
		title="Maintenance page"
		description="Show visitors a page while you work on the service."
		{accessory}
	>
		{#if query.isError}
			<RefreshNotice retrying={query.isFetching} onRetry={query.refetch} />
		{/if}
		<SettingsRow
			label="Show the maintenance page"
			description="Every domain answers with the page right away, even while the service is stopped."
			layout="toggle"
		>
			{#snippet control(id)}
				<Switch
					{id}
					bind:checked={() => maintenance.enabled, setEnabled}
					aria-busy={save.isPending}
					disabled={!canWrite}
				/>
			{/snippet}
		</SettingsRow>
		<SettingsRow
			label="Page"
			description={maintenance.html
				? 'Visitors see your own HTML.'
				: 'Visitors see a plain "Down for maintenance" page.'}
		>
			{#if canWrite}
				{#if maintenance.html}
					<Chip variant="ghost" onclick={resetPage}>
						Use the default page
					</Chip>
				{/if}
				<Chip variant="secondary" onclick={() => editPage(maintenance)}>
					{maintenance.html ? 'Edit HTML' : 'Use your own HTML'}
				</Chip>
			{/if}
		</SettingsRow>
	</SectionCard>
{:else}
	<SectionCard title="Maintenance page">
		<QueryFeedbackState
			{query}
			errorMessage="Couldn't load the maintenance page"
			loadingMessage="Loading the maintenance page"
		/>
	</SectionCard>
{/if}
