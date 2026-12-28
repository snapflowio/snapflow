<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { Sandbox } from '@snapflow/api-client';
import FeedbackState from '#lib/components/feedback/feedback-state.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import Skeleton, {
	SKELETON_SECTION_ROWS,
} from '#lib/components/ui/skeleton/skeleton.svelte';
import type { ForkTree } from '#lib/features/sandboxes/state/fork-tree.svelte.ts';
import ForkTreeNodeRow from './fork-tree-node-row.svelte';
import SandboxTreeRow from './sandbox-tree-row.svelte';

interface SandboxForkTreeModalProps {
	sandbox: Sandbox;
	tree: ForkTree;
}

let { sandbox, tree }: SandboxForkTreeModalProps = $props();
</script>

<ModalHeader>Fork tree</ModalHeader>
<ModalBody>
	<QueryView
		query={tree.query}
		errorMessage="Couldn't load the forks"
		variant="inline"
	>
		{#snippet pending()}
			<Skeleton class="h-7" repeat={SKELETON_SECTION_ROWS} fade />
		{/snippet}
		<ul class="flex flex-col gap-px">
			{#each tree.ancestors as ancestor (ancestor.id)}
				<li><SandboxTreeRow sandbox={ancestor} depth={0} /></li>
			{/each}
			<li><SandboxTreeRow {sandbox} depth={0} current /></li>
			{#each tree.children as fork (fork.id)}
				<ForkTreeNodeRow sandbox={fork} depth={1} />
			{/each}
		</ul>
		{#if tree.children.length === 0 && tree.ancestors.length === 0}
			<FeedbackState class="min-h-0 py-4" message="No forks" />
		{/if}
	</QueryView>
</ModalBody>
<ModalFooter cancelLabel="Close" />
