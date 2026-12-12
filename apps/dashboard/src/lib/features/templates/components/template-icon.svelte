<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Template } from '@snapflow/api-client';
import type { ClassValue } from 'svelte/elements';

export type TemplateIconSize = 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASS: Record<TemplateIconSize, string> = {
	sm: 'size-5',
	md: 'size-8',
	lg: 'size-10',
	xl: 'size-12',
};

const IMAGE_PIXELS: Record<TemplateIconSize, number> = {
	sm: 20,
	md: 32,
	lg: 40,
	xl: 48,
};

interface TemplateIconProps {
	template: Pick<Template, 'iconUrl' | 'presentation'>;
	size?: TemplateIconSize;
	class?: ClassValue;
}
</script>

<script lang="ts">
import { cn } from '#lib/utils/utils.ts';

let { template, size = 'md', class: className }: TemplateIconProps = $props();
</script>

<img
	src={template.iconUrl}
	alt=""
	aria-hidden="true"
	width={IMAGE_PIXELS[size]}
	height={IMAGE_PIXELS[size]}
	decoding="async"
	class={cn(
		'shrink-0 object-contain',
		SIZE_CLASS[size],
		template.presentation.monochromeIcon && 'dark:invert',
		className
	)}
>
