<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Snippet } from 'svelte';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

interface ServiceDeleteSectionProps {
	detail: ServiceDetail;
	children?: Snippet;
}
</script>

<script lang="ts">
import SectionCard from '#lib/components/detail/section-card.svelte';
import Trash from '#lib/components/icons/trash.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { deleteServiceDescription } from '#lib/features/services/lib/service-lifecycle.ts';

let { detail, children }: ServiceDeleteSectionProps = $props();
</script>

{#if detail.canDelete}
	<SectionCard id="delete">
		{@render children?.()}
		<SettingsRow
			label="Delete service"
			description={deleteServiceDescription(detail.service.kind)}
		>
			<Chip
				variant="destructive-secondary"
				leftIcon={Trash}
				onclick={detail.openDelete}
			>
				Delete service
			</Chip>
		</SettingsRow>
	</SectionCard>
{/if}
