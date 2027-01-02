<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { ClassValue } from 'svelte/elements';
import IconButton from '#lib/components/ui/icon-button.svelte';
import Check from '~icons/keyline-icons/check-two-tone';
import Duplicate from '~icons/keyline-icons/copy-two-tone';
import { CopyToClipboard } from './copy-to-clipboard.svelte.ts';

interface CopyCodeButtonProps {
	code: string;
	class?: ClassValue;
	label?: string;
}

let {
	code,
	class: className,
	label = 'Copy value',
}: CopyCodeButtonProps = $props();

const clipboard = new CopyToClipboard();
</script>

<IconButton
	{label}
	tooltipContent={clipboard.copied ? 'Copied' : label}
	icon={clipboard.copied ? Check : Duplicate}
	class={className}
	onclick={() => clipboard.copy(code)}
/>
