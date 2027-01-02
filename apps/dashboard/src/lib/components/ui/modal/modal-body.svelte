<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { HTMLAttributes } from 'svelte/elements';
import { scrollEdges } from '#lib/components/ui/overflow/scroll-fade.ts';
import { cn } from '#lib/utils/utils.ts';
import { useModal } from './modal-entry.svelte.ts';
import ModalFailureNotice from './modal-failure-notice.svelte';
import { modals } from './modal-stack.svelte.ts';

interface ModalBodyProps extends HTMLAttributes<HTMLDivElement> {
	ref?: HTMLDivElement | null;
}

let {
	class: className,
	children,
	ref = $bindable(null),
	...rest
}: ModalBodyProps = $props();

const modal = useModal();
</script>

<div
	bind:this={ref}
	class={cn(
		'scroll-fade flex min-h-0 w-full min-w-0 flex-1 flex-col gap-6 overflow-y-auto overflow-x-hidden overscroll-contain px-5 pb-6 *:shrink-0',
		modals.sheet ? 'pt-5' : 'pt-4',
		className
	)}
	{@attach scrollEdges}
	{...rest}
>
	{@render children?.()}
	{#if modal.failure}
		<ModalFailureNotice failure={modal.failure} />
	{/if}
</div>
