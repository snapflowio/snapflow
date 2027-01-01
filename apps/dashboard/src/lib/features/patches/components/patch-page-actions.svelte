<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { SERVICE_PATCH_LIMITS } from '@snapflow/schemas/service/constants/service-patch.constants';
import type { PatchWorkspace } from '#lib/features/patches/state/patch-workspace.svelte.ts';

interface PatchPageActionsProps {
	workspace: PatchWorkspace;
	supported: boolean;
}

const LIMIT_REASON = `A service can have at most ${SERVICE_PATCH_LIMITS.MAXIMUM_PATCHES_PER_SERVICE} patches. Delete one you no longer use.`;
</script>

<script lang="ts">
import HeaderActionCluster from '#lib/components/page/header-action-cluster.svelte';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import ArrowLeft from '~icons/keyline-icons/arrow-left-two-tone';
import FilePlus from '~icons/keyline-icons/file-plus-two-tone';
import FolderTree from '~icons/keyline-icons/folder-tree-two-tone';
import Plus from '~icons/keyline-icons/plus-two-tone';

let { workspace, supported }: PatchPageActionsProps = $props();

const full = $derived(
	workspace.list.patches.length >=
		SERVICE_PATCH_LIMITS.MAXIMUM_PATCHES_PER_SERVICE
);
const canAdd = $derived(workspace.canWrite && supported);
const listActions = $derived<HeaderAction[]>([
	{
		id: 'add',
		label: 'Add patch',
		icon: Plus,
		visible: canAdd,
		disabled: full,
		disabledReason: LIMIT_REASON,
		onSelect: workspace.add,
	},
]);
const fileActions = $derived<HeaderAction[]>([
	{
		id: 'back',
		label: 'All patches',
		icon: ArrowLeft,
		href: workspace.listHref,
	},
	{
		id: 'browse',
		label: 'Browse files',
		icon: FolderTree,
		visible:
			workspace.canBrowse && !workspace.browsing && workspace.path !== null,
		onSelect: workspace.browse,
	},
	{
		id: 'new-file',
		label: 'New file',
		icon: FilePlus,
		visible: canAdd,
		disabled: full,
		disabledReason: LIMIT_REASON,
		onSelect: workspace.startNaming,
	},
]);
</script>

<HeaderActionCluster
	size="compact"
	actions={workspace.open ? fileActions : listActions}
/>
