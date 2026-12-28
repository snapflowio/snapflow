<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Service } from '@snapflow/api-client';
import type { ServiceRecordDetail } from '#lib/features/services/lib/service-record.ts';
import type {
	SaveServiceSettings,
	ServiceRunSettings,
} from '#lib/features/services/lib/service-settings.ts';

interface ServiceHealthCheckViewProps {
	detail: ServiceRecordDetail<Service & ServiceRunSettings> & {
		save: SaveServiceSettings;
	};
	suggestedPort: number | undefined;
}
</script>

<script lang="ts">
import ServiceHealthCheckSection from '#lib/features/services/components/advanced/service-health-check-section.svelte';
import ServiceRestartPolicySection from '#lib/features/services/components/advanced/service-restart-policy-section.svelte';
import ServicePageFrame from '#lib/features/services/components/service-page-frame.svelte';
import ServiceRecordContent from '#lib/features/services/components/service-record-content.svelte';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

let { detail, suggestedPort }: ServiceHealthCheckViewProps = $props();

const service = getServiceDetail();
</script>

<ServicePageFrame page={ServicePage.HealthCheck}>
	<ServiceRecordContent {detail}>
		{#snippet children(settings)}
			{const section = $derived({
				settings,
				canWrite: service.canWrite,
				onSave: detail.save,
			})}
			<ServiceHealthCheckSection {...section} {suggestedPort} />
			<ServiceRestartPolicySection {...section} />
		{/snippet}
	</ServiceRecordContent>
</ServicePageFrame>
