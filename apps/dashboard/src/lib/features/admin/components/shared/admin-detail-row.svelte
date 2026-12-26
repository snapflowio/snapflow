<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { Snippet } from 'svelte';
import EmptyCell from '#lib/components/resource/table/empty-cell.svelte';
import SettingsCopyRow from '#lib/components/settings/settings-copy-row.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';

interface AdminDetailRowProps {
	label: string;
	info?: string;
	value?: string | null;
	mono?: boolean;
	copy?: string | null;
	copyLabel?: string;
	children?: Snippet;
}

const DEFAULT_COPY_LABEL = 'Copy';

let {
	label,
	info,
	value,
	mono = false,
	copy,
	copyLabel = DEFAULT_COPY_LABEL,
	children,
}: AdminDetailRowProps = $props();
</script>

{#if copy}
	<SettingsCopyRow {label} {info} value={copy} {copyLabel} />
{:else}
	<SettingsRow {label} {info}>
		{#if children}
			{@render children()}
		{:else if value}
			<span
				class={[
					'wrap-break-word min-w-0 text-pretty',
					mono && 'font-mono text-xs',
				]}
			>
				{value}
			</span>
		{:else}
			<EmptyCell />
		{/if}
	</SettingsRow>
{/if}
