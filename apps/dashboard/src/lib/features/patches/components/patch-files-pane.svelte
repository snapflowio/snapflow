<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { getPatchWorkspace } from '#lib/features/patches/state/patch-workspace.svelte.ts';
import PatchDocument from './patch-document.svelte';
import RepositoryTree from './repository-tree.svelte';

const workspace = getPatchWorkspace();
</script>

<div
	class={[
		'relative flex-1',
		workspace.browsing ? 'min-h-[720px] lg:min-h-[520px]' : 'min-h-[520px]',
	]}
>
	<div
		class={[
			'absolute inset-0 grid grid-cols-1 overflow-hidden rounded-2xl border border-border',
			workspace.browsing &&
				'grid-rows-[minmax(220px,40%)_minmax(0,1fr)] lg:grid-cols-[minmax(220px,32%)_minmax(0,1fr)] lg:grid-rows-1',
		]}
	>
		{#if workspace.browsing}
			<RepositoryTree />
		{/if}
		<div class="flex min-h-0 min-w-0 flex-col overflow-hidden">
			{#key workspace.documentKey}
				<PatchDocument />
			{/key}
		</div>
	</div>
</div>
