<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import QueryView from '#lib/components/feedback/query-view.svelte';
import LabeledCheckbox from '#lib/components/ui/checkbox/labeled-checkbox.svelte';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import type { ServiceSelection } from '#lib/features/projects/state/service-selection.svelte.ts';
import { serviceKindLabel } from '#lib/features/services/lib/service-kind.ts';

interface ServiceSelectionFieldProps {
	label: string;
	selection: ServiceSelection;
}

let { label, selection }: ServiceSelectionFieldProps = $props();
</script>

<ModalField {label}>
	<fieldset
		aria-label={label}
		class="flex max-h-60 min-w-0 flex-col gap-4 overflow-y-auto rounded-xl border border-border p-4"
	>
		<QueryView
			query={selection.query}
			errorMessage="Couldn't load the services"
			loadingMessage="Loading services"
		>
			{#each selection.groups as group (group.environment.id)}
				<div class="flex flex-col gap-2">
					<LabeledCheckbox
						checked={selection.groupState(group)}
						disabled={group.services.length === 0}
						onCheckedChange={(checked) =>
							selection.toggle(group.services, checked)}
					>
						<span class="font-medium">{group.environment.name}</span>
						{#if group.services.length === 0}
							(no services)
						{/if}
					</LabeledCheckbox>
					<fieldset
						aria-label={group.environment.name}
						class="flex min-w-0 flex-col gap-2 pl-6.5"
					>
						{#each group.services as service (service.id)}
							<LabeledCheckbox
								checked={selection.includes(service.id)}
								onCheckedChange={(checked) =>
									selection.toggle([service], checked)}
							>
								{service.name}
								<span class="text-(--text-muted)">
									({serviceKindLabel(service.kind)})
								</span>
							</LabeledCheckbox>
						{/each}
					</fieldset>
				</div>
			{/each}
		</QueryView>
	</fieldset>
</ModalField>
