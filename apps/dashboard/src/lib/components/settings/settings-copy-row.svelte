<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const CONCEALED_VALUE = '••••••••••••••••';
</script>

<script lang="ts">
import CopyCodeButton from '#lib/components/ui/clipboard/copy-code-button.svelte';
import IconButton from '#lib/components/ui/icon-button.svelte';
import EyeOff from '~icons/keyline-icons/eye-off-two-tone';
import Eye from '~icons/keyline-icons/eye-two-tone';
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

let revealed = $state(false);

const concealed = $derived(concealable && !revealed);
</script>

<SettingsRow {label} {info}>
	<span
		class="wrap-anywhere min-w-0 font-mono text-(--text-primary) text-xs leading-5"
	>
		{concealed ? CONCEALED_VALUE : value}
	</span>
	<span class="-mr-1 flex shrink-0 items-center">
		{#if concealable}
			<IconButton
				label={`${revealed ? 'Hide' : 'Show'} ${label}`}
				icon={revealed ? EyeOff : Eye}
				aria-pressed={revealed}
				onclick={() => {
					revealed = !revealed;
				}}
			/>
		{/if}
		<CopyCodeButton code={value} label={copyLabel} />
	</span>
</SettingsRow>
