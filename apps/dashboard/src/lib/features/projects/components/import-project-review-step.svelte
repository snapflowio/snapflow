<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ProjectImportPreview } from '@snapflow/api-client';

interface ImportProjectReviewProps {
	preview: ProjectImportPreview;
}
</script>

<script lang="ts">
import { scrollRegion } from '#lib/components/detail/scroll-region.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import WarningsNotice from '#lib/components/ui/warnings-notice.svelte';
import { serviceKindLabel } from '#lib/features/services/lib/service-kind.ts';
import { formatDateTime } from '#lib/utils/format.ts';
import { pluralize } from '#lib/utils/text.ts';

let { preview }: ImportProjectReviewProps = $props();

const serviceCount = $derived(
	preview.environments.reduce(
		(count, { services }) => count + services.length,
		0
	)
);
</script>

<p class="text-pretty text-(--text-muted) text-sm">
	<span class="font-medium text-(--text-primary)">{preview.projectName}</span>,
	exported {formatDateTime(preview.exportedAt)}, with
	{pluralize(preview.environments.length, 'environment')}
	and {pluralize(serviceCount, 'service')}.
</p>
<ModalField label="Contents">
	<div
		{...scrollRegion('Contents')}
		class="flex max-h-60 flex-col gap-4 overflow-y-auto rounded-xl border border-border p-4 text-sm outline-none focus-visible:focus-ring-inset"
	>
		{#each preview.environments as environment (environment.name)}
			<div class="flex flex-col gap-1.5">
				<p class="font-medium">{environment.name}</p>
				<ul class="flex flex-col gap-1.5">
					{#each environment.services as service (service.name)}
						<li class="flex justify-between gap-3">
							<span class="min-w-0 truncate">{service.name}</span>
							<span class="shrink-0 text-(--text-muted)">
								{serviceKindLabel(service.kind)}
							</span>
						</li>
					{:else}
						<li class="text-(--text-muted)">No services</li>
					{/each}
				</ul>
			</div>
		{/each}
	</div>
</ModalField>
<WarningsNotice
	title="Needs your attention after the import."
	warnings={preview.warnings}
/>
