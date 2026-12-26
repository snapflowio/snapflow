<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { TemplateSummary } from '@snapflow/api-client';

interface TemplateCardProps {
	template: TemplateSummary;
	href: string;
}
</script>

<script lang="ts">
import TemplateBookmarkButton from './template-bookmark-button.svelte';
import TemplateLogo from './template-logo.svelte';
import TemplateTags from './template-tags.svelte';

let { template, href }: TemplateCardProps = $props();
</script>

<article
	data-row-id={template.id}
	class="group/card relative flex min-h-36 min-w-0 flex-col gap-3 rounded-xl border border-border bg-surface-1 p-4 transition-colors duration-(--motion-quick) focus-within:bg-surface-3 hover-hover:bg-surface-3"
>
	<div class="flex min-w-0 items-start gap-3">
		<TemplateLogo src={template.logoUrl} darkSrc={template.logoDarkUrl} />
		<div class="flex min-w-0 flex-1 flex-col gap-0.5 self-center">
			<a
				{href}
				data-sveltekit-noscroll
				class="truncate font-medium text-(--text-primary) text-sm leading-4 outline-none after:absolute after:inset-0 after:rounded-xl after:content-[''] focus-visible:after:focus-ring"
			>
				{template.name}
			</a>
			<span class="truncate text-(--text-muted) text-xs">
				{template.version}
			</span>
		</div>
		<TemplateBookmarkButton
			templateId={template.id}
			name={template.name}
			bookmarked={template.bookmarked}
			class="relative z-10 -mt-1 -mr-1"
		/>
	</div>
	<p class="line-clamp-2 text-pretty text-(--text-muted) text-sm">
		{template.description}
	</p>
	<div class="mt-auto">
		<TemplateTags tags={template.tags} />
	</div>
</article>
