<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const BUILDER_NOTE =
	'This can take up to a minute. Snapflow starts a builder to read the repository, and you pay for the short time it runs.';

interface RepositoryLoadingProps {
	label: string;
	startsBuilder: boolean;
}
</script>

<script lang="ts">
import { DelayedReveal } from '#lib/components/ui/skeleton/delayed-reveal.svelte.ts';
import LoaderCircle from '~icons/keyline-icons/loader-circle-two-tone';

let { label, startsBuilder }: RepositoryLoadingProps = $props();

const reveal = new DelayedReveal();
</script>

<div
	role="status"
	aria-busy="true"
	class="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-6 py-4 text-center text-(--text-muted) text-sm"
>
	{#if reveal.visible}
		<span class="inline-flex items-center gap-2">
			<LoaderCircle
				class="size-4 text-(--text-icon) animate-spin motion-reduce:animate-none"
			/>
			{label}
		</span>
		{#if startsBuilder}
			<p class="max-w-sm text-balance text-xs">{BUILDER_NOTE}</p>
		{/if}
	{/if}
</div>
