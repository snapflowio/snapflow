<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const HIDDEN_CONTENT =
	"You can't see this patch because your role can't read environment variables.";
const DELETED_FILE =
	'This file is deleted before each build. Delete the patch to keep the file.';
const CHOOSE_PATCH = 'Choose a patch from the list';
const CHOOSE_FILE = 'Choose a file to patch';
const BROWSE_FIRST =
	'Browse the files of your repository, then choose one to patch.';
const NO_REPOSITORY =
	'This source has no repository to browse. Use New file to patch a file by its path.';
const NO_PATCH = 'This file has no patch.';
const NO_PATCH_BROWSE =
	'This file has no patch. Browse the repository to load it.';
</script>

<script lang="ts">
import { ServicePatchType } from '@snapflow/api-client';
import FeedbackState from '#lib/components/feedback/feedback-state.svelte';
import PaneConnecting from '#lib/components/feedback/pane-connecting.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { getPatchWorkspace } from '#lib/features/patches/state/patch-workspace.svelte.ts';
import { recoverFocus } from '#lib/features/services/lib/recover-focus.ts';
import WorkloadPaneError from '#lib/features/workloads/components/workload-pane-error.svelte';
import PatchEditor from './patch-editor.svelte';
import PatchFileMessage from './patch-file-message.svelte';
import RepositoryFilePane from './repository-file-pane.svelte';

const workspace = getPatchWorkspace();
const { query } = workspace.list;
const emptyMessage = $derived.by(() => {
	if (!workspace.canWrite) return CHOOSE_PATCH;
	if (workspace.browsing) return CHOOSE_FILE;
	return workspace.canBrowse ? BROWSE_FIRST : NO_REPOSITORY;
});

function browse(): void {
	workspace.browse();
	void recoverFocus();
}

const action = $derived(
	workspace.canBrowse && !workspace.browsing ? browseAction : undefined
);
</script>

{#snippet browseAction()}
	<Chip variant="secondary" size="compact" onclick={browse}>
		Browse files
	</Chip>
{/snippet}

{#if query.isPending}
	<PaneConnecting label="Loading" />
{:else if !query.data}
	<WorkloadPaneError
		inset={false}
		message="Couldn't load patches"
		onRetry={() => void query.refetch()}
	/>
{:else if workspace.path === null}
	<FeedbackState class="h-full" message={emptyMessage} {action} />
{:else if workspace.patch?.type === ServicePatchType.Delete}
	<PatchFileMessage path={workspace.path} message={DELETED_FILE} />
{:else if workspace.patch && workspace.patch.content === null}
	<PatchFileMessage path={workspace.path} message={HIDDEN_CONTENT} />
{:else if workspace.patch}
	<PatchEditor path={workspace.path} content={workspace.patch.content ?? ''} />
{:else if workspace.newPath === workspace.path && workspace.canWrite}
	<PatchEditor path={workspace.path} content="" isNewFile />
{:else if workspace.browsing}
	<RepositoryFilePane path={workspace.path} />
{:else}
	<PatchFileMessage
		path={workspace.path}
		message={workspace.canBrowse ? NO_PATCH_BROWSE : NO_PATCH}
		{action}
	/>
{/if}
