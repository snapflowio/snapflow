<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
interface PromptCopy {
	label: string;
	title: string;
	submitLabel: string;
}

export const FilesystemPromptMode = {
	CreateFolder: 'createFolder',
	CreateFile: 'createFile',
	Rename: 'rename',
	Move: 'move',
} as const;

export type FilesystemPromptMode =
	(typeof FilesystemPromptMode)[keyof typeof FilesystemPromptMode];

const NAME_LABEL = 'Name';
const PROMPT_COPY = {
	[FilesystemPromptMode.CreateFolder]: {
		title: 'New folder',
		label: NAME_LABEL,
		submitLabel: 'Create folder',
	},
	[FilesystemPromptMode.CreateFile]: {
		title: 'New file',
		label: NAME_LABEL,
		submitLabel: 'Create file',
	},
	[FilesystemPromptMode.Rename]: {
		title: 'Rename',
		label: NAME_LABEL,
		submitLabel: 'Rename',
	},
	[FilesystemPromptMode.Move]: {
		title: 'Move',
		label: 'Destination folder',
		submitLabel: 'Move',
	},
} as const satisfies Record<FilesystemPromptMode, PromptCopy>;

const INVALID_NAMES: ReadonlySet<string> = new Set(['', '.', '..']);
const PATH_SEPARATOR = '/';
const INVALID_NAME_MESSAGE = 'Use a single file or folder name without slashes';
const INVALID_FOLDER_MESSAGE =
	'Enter the full path of a folder, starting with /';

interface FilesystemPromptModalProps {
	mode: FilesystemPromptMode;
	initialValue?: string;
	onSubmit: (value: string) => Promise<void>;
}
</script>

<script lang="ts">
import { untrack } from 'svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';

let {
	mode,
	initialValue = '',
	onSubmit,
}: FilesystemPromptModalProps = $props();

const modal = useModal();
const inputId = $props.id();
const errorId = `${inputId}-error`;
const initial = untrack(() => initialValue);
let value = $state(initial);
let attempted = $state(false);

const { title, label, submitLabel } = $derived(PROMPT_COPY[mode]);
const normalizedValue = $derived(value.trim());
const moving = $derived(mode === FilesystemPromptMode.Move);
const invalid = $derived(
	moving
		? !normalizedValue.startsWith(PATH_SEPARATOR)
		: INVALID_NAMES.has(normalizedValue) ||
				normalizedValue.includes(PATH_SEPARATOR)
);
const invalidMessage = $derived(
	moving ? INVALID_FOLDER_MESSAGE : INVALID_NAME_MESSAGE
);
const errorMessage = $derived(attempted && invalid ? invalidMessage : null);

modal.guard({ dirty: () => value !== initial });

async function submit(event: SubmitEvent): Promise<void> {
	event.preventDefault();
	attempted = true;
	if (invalid) return;
	let done = false;
	await modal.run(async () => {
		await onSubmit(normalizedValue);
		done = true;
	}, null);
	if (done) modal.settle();
}
</script>

<ModalHeader>{title}</ModalHeader>
<form class="contents" novalidate onsubmit={(event) => void submit(event)}>
	<ModalBody>
		<ModalField {label} for={inputId} {errorId} error={errorMessage}>
			<ChipInput
				id={inputId}
				bind:value
				error={Boolean(errorMessage)}
				aria-describedby={errorMessage ? errorId : undefined}
			/>
		</ModalField>
	</ModalBody>
	<ModalFooter>
		{#snippet primary()}
			<Chip
				type="submit"
				variant="primary"
				loading={modal.pending}
				disabled={!normalizedValue}
			>
				{submitLabel}
			</Chip>
		{/snippet}
	</ModalFooter>
</form>
