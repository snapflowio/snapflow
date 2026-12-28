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
import EmptyCell from '#lib/components/resource/table/empty-cell.svelte';
import SettingsCopyRow from '#lib/components/settings/settings-copy-row.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';

let { sandbox }: { sandbox: Sandbox } = $props();
</script>

<SectionCard
	title="Sandbox details"
	description="Use the name or the ID in the SDK and the API."
	body="flush"
>
	<SettingsRows>
		<SettingsCopyRow label="Name" value={sandbox.name} copyLabel="Copy name" />
		<SettingsCopyRow
			label="Sandbox ID"
			value={sandbox.id}
			copyLabel="Copy sandbox ID"
		/>
		{#if sandbox.snapshot}
			<SettingsCopyRow
				label="Snapshot"
				value={sandbox.snapshot}
				copyLabel="Copy snapshot"
			/>
		{/if}
		<SettingsRow label="Created">
			{#if sandbox.createdAt}
				<Timestamp value={sandbox.createdAt} />
			{:else}
				<EmptyCell />
			{/if}
		</SettingsRow>
	</SettingsRows>
</SectionCard>
