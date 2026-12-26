<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const DEFAULT_TAIL_CHARACTERS = 4;
</script>

<script lang="ts">
import type { ClassValue } from 'svelte/elements';

interface MiddleTruncateProps {
	text: string;
	tail?: number;
	class?: ClassValue;
}

let {
	text,
	tail = DEFAULT_TAIL_CHARACTERS,
	class: className,
}: MiddleTruncateProps = $props();

const splitAt = $derived(Math.max(0, text.length - tail));
const end = $derived(text.slice(splitAt));
</script>

<span
	title={text}
	class={['flex min-w-0 overflow-hidden whitespace-pre', className]}
>
	<span class="min-w-0 overflow-hidden text-ellipsis"
		>{text.slice(0, splitAt)}<span class="text-[0px]">{end}</span></span
	>
	<span
		aria-hidden="true"
		data-tail={end}
		class="shrink-0 after:content-[attr(data-tail)]"
	></span>
</span>
