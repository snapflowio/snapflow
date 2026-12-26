<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import {
	STOP_GRACE_HINT,
	STOP_GRACE_LABEL,
	STOP_GRACE_PLACEHOLDER,
} from '#lib/features/sandboxes/lib/sandbox-stop.ts';
import type { SandboxStopDraft } from '#lib/features/sandboxes/state/sandbox-stop-draft.svelte.ts';

interface SandboxStopGraceFieldProps {
	draft: SandboxStopDraft;
}

let { draft }: SandboxStopGraceFieldProps = $props();

const id = $props.id();
const errorId = `${id}-error`;
const hintId = `${id}-hint`;
</script>

<ModalField
	label={STOP_GRACE_LABEL}
	for={id}
	hint={STOP_GRACE_HINT}
	error={draft.error}
	{errorId}
	{hintId}
>
	<ChipInput
		{id}
		bind:value={draft.grace}
		inputmode="numeric"
		autocomplete="off"
		placeholder={STOP_GRACE_PLACEHOLDER}
		error={draft.error !== null}
		aria-invalid={draft.error !== null}
		aria-describedby={draft.error === null ? hintId : errorId}
	/>
</ModalField>
