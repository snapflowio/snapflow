<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { Sandbox } from '@snapflow/api-client';
import SectionCard from '#lib/components/detail/section-card.svelte';
import SettingsCopyRow from '#lib/components/settings/settings-copy-row.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import {
	environmentNetworkLabel,
	environmentNetworkProblem,
} from '#lib/features/sandboxes/lib/sandbox-environment.ts';

interface EnvironmentNetworkStatusProps {
	sandbox: Sandbox;
	environmentMachineId: string | null | undefined;
	checking: boolean;
}

let { sandbox, environmentMachineId, checking }: EnvironmentNetworkStatusProps =
	$props();

const problem = $derived(
	checking ? null : environmentNetworkProblem(sandbox, environmentMachineId)
);
</script>

{#if problem}
	{const { title, info, action } = $derived(problem)}
	{#snippet fix()}
		{#if action}
			<Chip variant="secondary" href={action.href}>{action.label}</Chip>
		{/if}
	{/snippet}
	<Notice tone="warning" {title} {info} action={action ? fix : undefined} />
{/if}
<SectionCard
	title="Connection"
	description="Services in the environment reach the sandbox under this name."
	body="flush"
>
	<SettingsRows>
		<SettingsRow label="Status">{environmentNetworkLabel(sandbox)}</SettingsRow>
		<SettingsCopyRow
			label="Name in the network"
			value={sandbox.id}
			copyLabel="Copy the name in the network"
		/>
	</SettingsRows>
</SectionCard>
