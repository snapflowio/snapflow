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
import { cn } from '#lib/utils/utils.ts';

interface AuthFormMessageProps {
	type: 'error' | 'success';
	id?: string;
	align?: 'left' | 'center';
	children: Snippet;
}

let { type, id, align = 'left', children }: AuthFormMessageProps = $props();
</script>

<div
	{id}
	role={type === 'error' ? 'alert' : 'status'}
	class={cn(
		'rounded-xl p-4 text-sm',
		align === 'center' && 'text-center',
		type === 'error'
			? 'bg-(--badge-error-bg) text-(--text-error)'
			: 'bg-surface-active text-(--text-primary)'
	)}
>
	<p>{@render children()}</p>
</div>
