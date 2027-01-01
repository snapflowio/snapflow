<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

interface ServiceChangesBannerProps {
	detail: ServiceDetail;
}
</script>

<script lang="ts">
import { watch } from 'runed';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import Notice from '#lib/components/ui/notice.svelte';
import ServiceChangesModal from '#lib/features/services/components/service-changes-modal.svelte';
import { recoverFocus } from '#lib/features/services/lib/recover-focus.ts';
import { changesSummary } from '#lib/features/services/lib/service-changes.ts';
import { ServiceChanges } from '#lib/features/services/state/service-changes.svelte.ts';
import { pluralize } from '#lib/utils/text.ts';
import RefreshCw from '~icons/keyline-icons/refresh-cw-two-tone';
import Rocket from '~icons/keyline-icons/rocket-two-tone';

let { detail }: ServiceChangesBannerProps = $props();

const changes = new ServiceChanges(() => detail);
watch(
	() => changes.visible,
	(visible, wasVisible) => {
		if (wasVisible && !visible) void recoverFocus();
	}
);

const title = $derived(
	`${pluralize(changes.items.length, 'change')} not applied yet`
);
</script>

{#if changes.visible}
	<Notice
		tone="warning"
		announce={false}
		{title}
		description={changesSummary(changes.items)}
	>
		{#snippet action()}
			<Chip
				size="compact"
				onclick={() => {
					void modals.open(ServiceChangesModal, { detail, changes });
				}}
			>
				Details
			</Chip>
			{#if detail.canDeploy}
				<Chip
					size="compact"
					variant="primary"
					leftIcon={changes.needsDeploy ? Rocket : RefreshCw}
					loading={changes.pending}
					onclick={changes.apply}
				>
					{changes.needsDeploy ? 'Deploy' : 'Reload'}
				</Chip>
			{/if}
		{/snippet}
	</Notice>
{/if}
