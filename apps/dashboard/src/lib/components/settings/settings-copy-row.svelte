<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import ChipCopyInput from '#lib/components/ui/chip/chip-copy-input.svelte';
import SettingsRow from './settings-row.svelte';

interface SettingsCopyRowProps {
	label: string;
	value: string;
	copyLabel: string;
	info?: string;
	concealable?: boolean;
}

let {
	label,
	value,
	copyLabel,
	info,
	concealable = false,
}: SettingsCopyRowProps = $props();
</script>

<SettingsRow {label} {info} layout="split">
	{#snippet control(id)}
		<ChipCopyInput {id} {value} {copyLabel} {concealable} valueName={label} />
	{/snippet}
</SettingsRow>
