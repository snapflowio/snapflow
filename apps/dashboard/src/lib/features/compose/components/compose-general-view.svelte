<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';

const SHEET_OPTIONS = { size: ModalSize.WideSheet } as const;
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { convertedComposeQueryOptions } from '#lib/api/compose.ts';
import HeaderActionCluster from '#lib/components/page/header-action-cluster.svelte';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import WarningsNotice from '#lib/components/ui/warnings-notice.svelte';
import { getComposeDetail } from '#lib/features/compose/state/compose-detail.svelte.ts';
import ServiceDetailsCard from '#lib/features/services/components/general/service-details-card.svelte';
import ServicePageFrame from '#lib/features/services/components/service-page-frame.svelte';
import ServiceRecordContent from '#lib/features/services/components/service-record-content.svelte';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import TemplateOrigin from '#lib/features/templates/components/template-origin.svelte';
import FileCheck from '~icons/keyline-icons/file-check-two-tone';
import ComposeDeleteSection from './compose-delete-section.svelte';
import ComposeSourceSection from './compose-source-section.svelte';
import ConvertedComposeSheet from './converted-compose-sheet.svelte';

const service = getServiceDetail();
const detail = getComposeDetail();
const converted = createQuery(() => ({
	...convertedComposeQueryOptions(service.serviceId),
	enabled: !service.deploying,
}));
const config = $derived(converted.data?.config ?? null);
const actions: readonly HeaderAction[] = $derived([
	{
		id: 'converted',
		label: 'Converted file',
		icon: FileCheck,
		visible: config !== null,
		tooltip: 'The Compose file the last deployment ran',
		onSelect: () => {
			if (config !== null) {
				void modals.open(ConvertedComposeSheet, { config }, SHEET_OPTIONS);
			}
		},
	},
]);
</script>

{#snippet pageActions()}
	<HeaderActionCluster size="compact" {actions} />
{/snippet}

<ServicePageFrame page={ServicePage.General} actions={pageActions}>
	<ServiceRecordContent {detail}>
		{#snippet children(compose)}
			<WarningsNotice
				title="Some settings in the Compose file have no effect."
				warnings={converted.data?.warnings ?? []}
			/>
			{#if compose.templateId}
				<TemplateOrigin
					templateId={compose.templateId}
					projectId={service.projectId}
					environmentId={service.environmentId}
				/>
			{/if}
			<ServiceDetailsCard
				service={compose}
				canWrite={service.canWrite}
				onSave={detail.save}
			/>
			<ComposeSourceSection {compose} canWrite={service.canWrite} />
		{/snippet}
	</ServiceRecordContent>
	<ComposeDeleteSection />
</ServicePageFrame>
