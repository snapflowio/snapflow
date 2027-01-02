<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import * as z from 'zod';
import { ROOT_PATH } from '#lib/api/workloads/filesystem-path.ts';

const NESTED_MOVE_MESSAGE = 'A folder cannot be moved inside itself.';

const filesystemSearchSchema = z.object({
	path: z.string().startsWith(ROOT_PATH).optional().catch(undefined),
});
</script>

<script lang="ts">
import {
	createMutation,
	createQuery,
	useQueryClient,
} from '@tanstack/svelte-query';
import { onMount } from 'svelte';
import { showApiError } from '#lib/api/errors/show-api-error.ts';
import { SnapflowError } from '#lib/api/errors/snapflow-error.ts';
import {
	createFileMutationOptions,
	createFolderMutationOptions,
	deleteNodeMutationOptions,
	moveNodeMutationOptions,
	renameNodeMutationOptions,
	saveFileMutationOptions,
	setPermissionsMutationOptions,
} from '#lib/api/workloads/files-mutations.ts';
import {
	downloadNode,
	fileDetailsQueryOptions,
	filesystemQueryKeys,
} from '#lib/api/workloads/files-queries.ts';
import {
	type FilesystemNode,
	getFilesystemAncestorPaths,
	getFilesystemParentPath,
	isSameOrDescendantPath,
	joinFilesystemPath,
} from '#lib/api/workloads/filesystem-path.ts';
import type { ToolboxClient } from '#lib/api/workloads/toolbox.ts';
import PaneConnecting from '#lib/components/feedback/pane-connecting.svelte';
import RefreshNotice from '#lib/components/feedback/refresh-notice.svelte';
import { focusMainContent } from '#lib/components/layouts/main-content.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';
import WorkloadPaneError from '#lib/features/workloads/components/workload-pane-error.svelte';
import { FileUploads } from '#lib/features/workloads/state/files/file-uploads.svelte.ts';
import { FilesystemExplorer } from '#lib/features/workloads/state/files/filesystem-explorer.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import FilePermissionsModal from './file-permissions-modal.svelte';
import FilePreviewPane from './file-preview-pane.svelte';
import FilesystemPromptModal, {
	FilesystemPromptMode,
} from './filesystem-prompt-modal.svelte';
import FilesystemToolbar from './filesystem-toolbar.svelte';
import FilesystemTree from './filesystem-tree.svelte';
import FilesystemVolumesBar from './filesystem-volumes-bar.svelte';

interface FilesystemWorkspaceProps {
	client: ToolboxClient;
	notice?: string;
	volumePaths?: readonly string[];
}

let { client, notice, volumePaths = [] }: FilesystemWorkspaceProps = $props();

const queryClient = useQueryClient();
const searchParams = new SearchParams(filesystemSearchSchema);
const selectedPath = $derived(searchParams.current.path ?? null);
let visibleFilePaths = $state.raw<readonly string[]>([]);

const selectedNodeQuery = createQuery(() =>
	fileDetailsQueryOptions(client, selectedPath)
);
const selectedNode = $derived(
	selectedPath ? (selectedNodeQuery.data ?? null) : null
);
const createFileMutation = createMutation(() =>
	createFileMutationOptions(client, queryClient)
);
const createFolderMutation = createMutation(() =>
	createFolderMutationOptions(client, queryClient)
);
const saveMutation = createMutation(() =>
	saveFileMutationOptions(client, queryClient)
);
const permissionsMutation = createMutation(() =>
	setPermissionsMutationOptions(client, queryClient)
);
const deleteMutation = createMutation(() =>
	deleteNodeMutationOptions(client, queryClient)
);
const renameMutation = createMutation(() =>
	renameNodeMutationOptions(client, queryClient)
);
const moveMutation = createMutation(() =>
	moveNodeMutationOptions(client, queryClient)
);
const uploads = new FileUploads(() => ({
	client,
	queryClient,
	onUploaded: async ({ parentPath, succeeded }) => {
		const [firstFile] = succeeded;
		if (!firstFile) return;
		const firstPath = joinFilesystemPath(parentPath, firstFile.name);
		await explorer.refreshPath(parentPath);
		await explorer.expandPathAncestors(firstPath);
		select(firstPath);
		explorer.revealPath(firstPath);
	},
}));
const targetDirectory = $derived.by(() => {
	if (!selectedNode) return ROOT_PATH;
	return selectedNode.isDir
		? selectedNode.path
		: getFilesystemParentPath(selectedNode.path);
});
const anyMutationPending = $derived(
	createFileMutation.isPending ||
		createFolderMutation.isPending ||
		saveMutation.isPending ||
		permissionsMutation.isPending ||
		deleteMutation.isPending ||
		renameMutation.isPending ||
		moveMutation.isPending ||
		uploads.isPending
);
const editable = $derived(
	selectedNode !== null &&
		selectedNode.path !== ROOT_PATH &&
		!anyMutationPending
);

const select = (path: string | null) => {
	if (path === selectedPath) return;
	void searchParams.update({ path: path ?? undefined });
};

const openPath = async (path: string) => {
	await explorer.expandPathAncestors(path);
	explorer.tree.expandItem(path);
	select(path);
	explorer.revealPath(path);
};
const createFile = async (name: string) => {
	const { path } = await createFileMutation.mutateAsync({
		name,
		parentPath: targetDirectory,
	});
	await openPath(path);
	toast.success(`Created ${name}`);
};
const createFolder = async (name: string) => {
	const { path } = await createFolderMutation.mutateAsync({
		name,
		parentPath: targetDirectory,
	});
	await openPath(path);
	toast.success(`Created ${name}`);
};
const renameNode = async (name: string) => {
	if (!selectedNode) return;
	const parentPath = getFilesystemParentPath(selectedNode.path);
	const destination = joinFilesystemPath(parentPath, name);
	await renameMutation.mutateAsync({
		destination,
		source: selectedNode.path,
	});
	await explorer.refreshPath(parentPath);
	select(destination);
	toast.success(`Renamed to ${name}`);
};
const moveToFolder = async (folder: string) => {
	if (!selectedNode) return;
	const { name, path } = selectedNode;
	const parentPath = getFilesystemParentPath(path);
	const segments = getFilesystemAncestorPaths(folder);
	const destination = joinFilesystemPath(segments.at(-1) ?? ROOT_PATH, name);
	if (destination === path) return;
	await moveNode(path, destination);
	await explorer.refreshPath(parentPath);
	await openPath(destination);
	toast.success(`Moved ${name}`);
};
const deleteNode = async () => {
	if (!selectedNode) return;
	const node = selectedNode;
	const deleted = await confirm({
		title: node.isDir ? 'Delete folder' : 'Delete file',
		text: [
			'Are you sure you want to delete ',
			{ text: node.name, bold: true },
			'? ',
			node.isDir
				? { text: 'Everything inside it will be deleted too.', error: true }
				: { text: 'This cannot be undone.', error: true },
		],
		confirmLabel: node.isDir ? 'Delete folder' : 'Delete file',
		tone: ConfirmTone.Danger,
		action: () => deleteMutation.mutateAsync(node),
	});
	if (!deleted) return;
	const parentPath = getFilesystemParentPath(node.path);
	await explorer.refreshPath(parentPath);
	select(null);
	visibleFilePaths = [];
	if (explorer.search.enabled) focusMainContent();
	else if (parentPath === ROOT_PATH) explorer.tree.keyboard.focusTree();
	else explorer.tree.keyboard.focusPath(parentPath);
	toast.success(`Deleted ${node.name}`);
};
const prompt = (
	mode: FilesystemPromptMode,
	onSubmit: (name: string) => Promise<void>,
	initialValue?: string
) => {
	void modals.open(FilesystemPromptModal, { mode, onSubmit, initialValue });
};
const changePermissions = () => {
	const node = selectedNode;
	if (!node) return;
	void modals.open(FilePermissionsModal, {
		node,
		onSave: (permissions) =>
			permissionsMutation.mutateAsync({ path: node.path, permissions }),
	});
};
const moveNode = async (source: string, destination: string) => {
	if (isSameOrDescendantPath(destination, source)) {
		toast.error(NESTED_MOVE_MESSAGE);
		throw new SnapflowError(NESTED_MOVE_MESSAGE);
	}
	await moveMutation.mutateAsync({ destination, source });
	if (selectedPath && isSameOrDescendantPath(selectedPath, source)) {
		select(`${destination}${selectedPath.slice(source.length)}`);
	}
};
const explorer = new FilesystemExplorer(() => ({
	client,
	onMove: moveNode,
	onSelect: (path, filePaths) => {
		select(path);
		visibleFilePaths = filePaths;
	},
}));
const uploadFiles = (files: readonly File[]) =>
	uploads.request(files, targetDirectory);
const download = async (node: FilesystemNode) => {
	try {
		await downloadNode(client, node);
	} catch (error) {
		showApiError(error, `Failed to download ${node.name}`);
	}
};
const refresh = () =>
	queryClient.invalidateQueries({
		queryKey: filesystemQueryKeys.all(client.scope),
	});

onMount(() => {
	if (selectedPath === null) return;
	const path = selectedPath;
	void explorer.expandPathAncestors(path).then(() => {
		explorer.select(path);
		explorer.showPath(path);
	});
});
</script>

<div class="flex h-full min-h-0 flex-col">
	<FilesystemToolbar
		busy={anyMutationPending}
		{explorer}
		onCreateFile={() => prompt(FilesystemPromptMode.CreateFile, createFile)}
		onCreateFolder={() =>
			prompt(FilesystemPromptMode.CreateFolder, createFolder)}
		onRefresh={() => void refresh()}
		onUpload={(files) => void uploadFiles(files)}
	/>
	{#if notice || volumePaths.length > 0}
		<FilesystemVolumesBar
			{notice}
			{volumePaths}
			onOpen={(path) => void openPath(path)}
		/>
	{/if}
	<div
		class="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(220px,40%)_minmax(0,1fr)] md:grid-cols-[minmax(260px,32%)_minmax(0,1fr)] md:grid-rows-1"
	>
		<FilesystemTree {explorer} {selectedPath} />
		<div class="flex min-h-0 flex-col overflow-hidden">
			{#if selectedNodeQuery.isFetching && selectedPath && !selectedNode}
				<PaneConnecting label="Loading" />
			{:else if selectedNodeQuery.isLoadingError}
				<WorkloadPaneError
					inset={false}
					message="This item could not be loaded"
					onRetry={() => void selectedNodeQuery.refetch()}
				/>
			{:else}
				{#if selectedNodeQuery.isError}
					<RefreshNotice
						class="border-border border-b px-4 py-2"
						retrying={selectedNodeQuery.isFetching}
						onRetry={selectedNodeQuery.refetch}
					/>
				{/if}
				<div class="min-h-0 flex-1">
					<FilePreviewPane
						{client}
						filePaths={visibleFilePaths}
						node={selectedNode}
						{editable}
						onSave={async (node, content) => {
							await saveMutation.mutateAsync({ node, content });
						}}
						onRename={() =>
							prompt(
								FilesystemPromptMode.Rename,
								renameNode,
								selectedNode?.name
							)}
						onMove={() =>
							prompt(
								FilesystemPromptMode.Move,
								moveToFolder,
								selectedNode
									? getFilesystemParentPath(selectedNode.path)
									: ROOT_PATH
							)}
						onChangePermissions={changePermissions}
						onDelete={() => void deleteNode()}
						onDownload={(node) => void download(node)}
						onSelect={(path) => {
							select(path);
							explorer.revealPath(path);
						}}
						onUpload={(files) => void uploadFiles(files)}
					/>
				</div>
			{/if}
		</div>
	</div>
</div>
