<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ClassValue } from 'svelte/elements';

export type TemplateLogoSize = 'xs' | 'sm' | 'md' | 'lg';

interface TemplateLogoProps {
	src: string;
	darkSrc?: string | null;
	size?: TemplateLogoSize;
	class?: ClassValue;
}

const SIZE_CLASS: Record<TemplateLogoSize, string> = {
	xs: 'size-4',
	sm: 'size-6',
	md: 'size-8',
	lg: 'size-12',
};

const DARK_LOGO_OUTLINE_CLASS = 'drop-shadow-[0_0_1px_rgb(255_255_255/0.55)]';
</script>

<script lang="ts">
import { cn } from '#lib/utils/utils.ts';

let {
	src,
	darkSrc = null,
	size = 'md',
	class: className,
}: TemplateLogoProps = $props();
</script>

<img
	src={darkSrc ?? src}
	alt=""
	aria-hidden="true"
	loading="lazy"
	decoding="async"
	class={cn(
		'shrink-0 object-contain',
		SIZE_CLASS[size],
		!darkSrc && DARK_LOGO_OUTLINE_CLASS,
		className
	)}
>
