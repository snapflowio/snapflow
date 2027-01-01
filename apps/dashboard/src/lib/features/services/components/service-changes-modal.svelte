<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ServiceChanges } from '#lib/features/services/state/service-changes.svelte.ts';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

interface ServiceChangesModalProps {
	detail: ServiceDetail;
	changes: ServiceChanges;
}

const DETAILS_TITLE = 'Unapplied changes';
</script>

<script lang="ts">
import Badge from '#lib/components/ui/badge.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import {
	CHANGE_TYPE_BADGE,
	CHANGE_TYPE_LABEL,
	changeFieldLabel,
	changeId,
} from '#lib/features/services/lib/service-changes.ts';
import RefreshCw from '~icons/keyline-icons/refresh-cw-two-tone';
import Rocket from '~icons/keyline-icons/rocket-two-tone';

let { detail, changes }: ServiceChangesModalProps = $props();

const modal = useModal();
const explanation = $derived(
	changes.needsDeploy
		? 'These settings are saved. The running version uses them after a deploy.'
		: 'These settings are saved. The running version uses them after a reload.'
);

function apply(): void {
	modal.settle();
	changes.apply();
}
</script>

<ModalHeader>{DETAILS_TITLE}</ModalHeader>
<ModalBody>
	<p class="text-pretty text-(--text-muted) text-sm">{explanation}</p>
	<ul
		class="rows-inset flex max-h-80 flex-col overflow-y-auto surface-card rounded-xl [--card-padding:--spacing(4)]"
	>
		{#each changes.items as change (changeId(change))}
			<li class="flex min-h-11 items-center gap-3 px-4 py-2 text-sm">
				<span class="shrink-0 text-(--text-primary)">
					{changeFieldLabel(change)}
				</span>
				{#if change.key !== null}
					<code
						class="min-w-0 truncate font-mono text-(--text-muted) text-xs"
						title={change.key}
					>
						{change.key}
					</code>
				{/if}
				<span class="ml-auto shrink-0">
					<Badge size="sm" variant={CHANGE_TYPE_BADGE[change.type]}>
						{CHANGE_TYPE_LABEL[change.type]}
					</Badge>
				</span>
			</li>
		{/each}
	</ul>
</ModalBody>
<ModalFooter cancelLabel="Close">
	{#snippet primary()}
		{#if detail.canDeploy}
			<Chip
				variant="primary"
				leftIcon={changes.needsDeploy ? Rocket : RefreshCw}
				loading={changes.pending}
				onclick={apply}
			>
				{changes.needsDeploy ? 'Deploy' : 'Reload'}
			</Chip>
		{/if}
	{/snippet}
</ModalFooter>
