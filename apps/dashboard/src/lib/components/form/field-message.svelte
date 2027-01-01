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
import { cn } from '#lib/utils/utils.ts';
import CircleAlert from '~icons/keyline-icons/circle-alert-two-tone';
import { FIELD_ERROR_CLASS } from './field-layout.ts';

interface FieldMessageProps extends HTMLAttributes<HTMLParagraphElement> {
	message: string;
}

let {
	message,
	role = 'alert',
	class: className,
	...rest
}: FieldMessageProps = $props();
</script>

<p {...rest} {role} class={cn(FIELD_ERROR_CLASS, 'flex gap-1.5', className)}>
	<CircleAlert aria-hidden="true" class="mt-0.75 size-3.5 shrink-0" />
	<span class="min-w-0 text-pretty">{message}</span>
</p>
