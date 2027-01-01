<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const MARKDOWN_LANGUAGE = 'markdown';
interface EditedFile {
	node: FilesystemNode;
	content: string;
}

const PREVIEW_FAILED_MESSAGE = 'This file could not be previewed';

const contentsLabel = (file: FilesystemNode) => `Contents of ${file.name}`;
</script>

<script lang="ts">
import { formatBytes } from '@snapflow/schemas/common/utils/format-bytes.util';
import { createQuery } from '@tanstack/svelte-query';
import { tick } from 'svelte';
import {
	FILE_PREVIEW_MAXIMUM_BYTES,
	FILE_PREVIEW_VIRTUALIZATION_BYTES,
	FILE_PREVIEW_WRAP_MAXIMUM_BYTES,
	FILE_RICH_PREVIEW_MAXIMUM_BYTES,
	filePreviewQueryOptions,
} from '#lib/api/workloads/files-queries.ts';
import type { FilesystemNode } from '#lib/api/workloads/filesystem-path.ts';
import type { ToolboxClient } from '#lib/api/workloads/toolbox.ts';
import FeedbackState from '#lib/components/feedback/feedback-state.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import WorkloadPaneError from '#lib/features/workloads/components/workload-pane-error.svelte';
import WorkloadPaneQuery from '#lib/features/workloads/components/workload-pane-query.svelte';
import { survivesEditing } from '#lib/features/workloads/lib/files/file-edit.ts';
import { getCodeLanguage } from '#lib/features/workloads/lib/files/highlighter.ts';
import Download from '~icons/keyline-icons/download-two-tone';
import DirectoryUpload from './directory-upload.svelte';
import FileEditor from './file-editor.svelte';
import FilePreviewHeader from './file-preview-header.svelte';
import ImagePreview from './image-preview.svelte';
import TextPreview from './text-preview.svelte';

interface FilePreviewPaneProps {
	client: ToolboxClient;
	filePaths: readonly string[];
	node: FilesystemNode | null;
	onDownload: (node: FilesystemNode) => void;
	onSelect: (path: string) => void;
	onUpload?: (files: readonly File[]) => void;
	editable: boolean;
	onSave: (node: FilesystemNode, content: string) => Promise<void>;
	onRename: () => void;
	onMove: () => void;
	onChangePermissions: () => void;
	onDelete: () => void;
}

let {
	client,
	filePaths,
	node,
	onDownload,
	onSelect,
	onUpload,
	editable,
	onSave,
	onRename,
	onMove,
	onChangePermissions,
	onDelete,
}: FilePreviewPaneProps = $props();

const previewQuery = createQuery(() => filePreviewQueryOptions(client, node));
const nodePath = $derived(node?.path);
let wrapLines = $derived(nodePath !== undefined);
let editedFile = $state.raw<EditedFile | null>(null);
const textContent = $derived(
	previewQuery.data?.kind === 'text' ? previewQuery.data.content : null
);
const canEdit = $derived(
	previewQuery.data?.kind === 'text' &&
		previewQuery.data.editable &&
		survivesEditing(previewQuery.data.content)
);
let preview = $state<HTMLElement | null>(null);

function closeEditor(): void {
	const showsPreviewNext =
		editedFile !== null && editedFile.node.path === nodePath;
	editedFile = null;
	if (showsPreviewNext) void tick().then(() => preview?.focus());
}
</script>

{#snippet richPreviewFailed()}
	<WorkloadPaneError inset={false} message={PREVIEW_FAILED_MESSAGE} />
{/snippet}

{#snippet textFileBody(file: FilesystemNode, content: string, wrap: boolean)}
	{const language = $derived(getCodeLanguage(file.path))}
	{const canRenderRichPreview = $derived(
		file.size <= FILE_RICH_PREVIEW_MAXIMUM_BYTES
	)}
	{#if language === MARKDOWN_LANGUAGE && canRenderRichPreview}
		{#await import(
			'./markdown-preview.svelte'
		) then { default: MarkdownPreview }}
			<MarkdownPreview {content} label={contentsLabel(file)} />
		{:catch}
			{@render richPreviewFailed()}
		{/await}
	{:else if language && canRenderRichPreview}
		{#await import('./code-preview.svelte') then { default: CodePreview }}
			<CodePreview code={content} {language} label={contentsLabel(file)} />
		{:catch}
			{@render richPreviewFailed()}
		{/await}
	{:else}
		<TextPreview
			{content}
			label={contentsLabel(file)}
			virtualized={file.size >= FILE_PREVIEW_VIRTUALIZATION_BYTES}
			wrapLines={wrap}
		/>
	{/if}
{/snippet}

{#if !node}
	<FeedbackState class="h-full" message="Select a file or folder" />
{:else if node.isDir}
	<div class="flex h-full min-h-0 flex-col">
		<FilePreviewHeader
			{node}
			{editable}
			{onRename}
			{onMove}
			{onChangePermissions}
			{onDelete}
			{onDownload}
		/>
		<div class="min-h-0 flex-1">
			<DirectoryUpload {node} {onUpload} />
		</div>
	</div>
{:else if editedFile?.node.path === node.path}
	<FileEditor
		node={editedFile.node}
		content={editedFile.content}
		{onSave}
		onClose={closeEditor}
	/>
{:else}
	{const file = $derived(node)}
	{const canWrap = $derived(file.size <= FILE_PREVIEW_WRAP_MAXIMUM_BYTES)}
	<section
		bind:this={preview}
		aria-label={`Preview of ${file.name}`}
		tabindex="-1"
		class="flex h-full min-h-0 flex-col outline-none"
	>
		<FilePreviewHeader
			node={file}
			{editable}
			onEdit={canEdit && textContent !== null
				? () => {
						editedFile = { node: file, content: textContent };
					}
				: undefined}
			{onRename}
			{onMove}
			{onChangePermissions}
			{onDelete}
			{filePaths}
			{onSelect}
			{onDownload}
			{textContent}
			{canWrap}
			{wrapLines}
			onToggleWrap={() => {
				wrapLines = !wrapLines;
			}}
		/>
		<div class="flex min-h-0 flex-1 flex-col overflow-hidden">
			{#if file.size > FILE_PREVIEW_MAXIMUM_BYTES}
				<FeedbackState
					class="h-full"
					message={`${file.name} is ${formatBytes(file.size)}, over the ${formatBytes(FILE_PREVIEW_MAXIMUM_BYTES)} preview limit`}
				>
					{#snippet action()}
						<Chip leftIcon={Download} onclick={() => onDownload(file)}>
							Download
						</Chip>
					{/snippet}
				</FeedbackState>
			{:else}
				<WorkloadPaneQuery
					query={previewQuery}
					inset={false}
					loadingLabel="Loading"
					errorMessage={PREVIEW_FAILED_MESSAGE}
				>
					{#snippet children(loaded)}
						<div class="ph-no-capture min-h-0 flex-1">
							{#if loaded.kind === 'binary'}
								<FeedbackState
									class="h-full"
									message="Binary files cannot be previewed"
								/>
							{:else if loaded.kind === 'image'}
								<ImagePreview blob={loaded.blob} name={file.name} />
							{:else}
								{@render textFileBody(
									file,
									loaded.content,
									canWrap && wrapLines
								)}
							{/if}
						</div>
					{/snippet}
				</WorkloadPaneQuery>
			{/if}
		</div>
	</section>
{/if}
