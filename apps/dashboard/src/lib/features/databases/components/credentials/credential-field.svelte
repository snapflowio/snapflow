<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Snippet } from 'svelte';
import type { FieldLayout } from '#lib/components/form/field-frame.svelte';
import type {
	CredentialSelector,
	CredentialsSource,
} from '#lib/features/databases/state/credentials-source.svelte.ts';

interface CredentialFieldProps {
	label: string;
	source: CredentialsSource;
	select: CredentialSelector;
	missing?: string;
	action?: Snippet;
	layout?: FieldLayout;
}

const MASK_LENGTH = 24;
const MASK = '\u2022'.repeat(MASK_LENGTH);
const DEFAULT_MISSING = 'Not available';
const LOADING_LABEL = 'Loading';
</script>

<script lang="ts">
import FieldFrame from '#lib/components/form/field-frame.svelte';
import { submitMutation } from '#lib/components/form/submit.ts';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import { CopyToClipboard } from '#lib/components/ui/clipboard/copy-to-clipboard.svelte.ts';
import IconButton from '#lib/components/ui/icon-button.svelte';
import Check from '~icons/keyline-icons/check-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import EyeOff from '~icons/keyline-icons/eye-off-two-tone';
import Eye from '~icons/keyline-icons/eye-two-tone';

let {
	label,
	source,
	select,
	missing = DEFAULT_MISSING,
	action,
	layout,
}: CredentialFieldProps = $props();

const inputId = $props.id();
const clipboard = new CopyToClipboard();
let revealed = $state(false);
const value = $derived(source.current && select(source.current));
const shown = $derived(revealed && value !== null);
const unavailable = $derived(source.current !== null && value === null);

async function toggle(): Promise<void> {
	revealed = !shown && (await submitMutation(() => source.read(select)));
}

async function requireValue(): Promise<string> {
	const content = await source.read(select);
	if (content === null) throw new Error(missing);
	return content;
}
</script>

{#snippet controls()}
	<IconButton
		label={shown ? `Hide ${label}` : `Show ${label}`}
		icon={shown ? EyeOff : Eye}
		disabledReason={source.pending ? LOADING_LABEL : undefined}
		onclick={toggle}
	/>
	<IconButton
		label={clipboard.label(`Copy ${label}`)}
		icon={clipboard.copied ? Check : Copy}
		disabledReason={source.pending ? LOADING_LABEL : undefined}
		onclick={() => void clipboard.copy(value ?? requireValue)}
	/>
{/snippet}

{#snippet missingHint()}
	<span role="status">{missing}</span>
{/snippet}

<FieldFrame
	id={inputId}
	{label}
	labelExtra={action}
	hint={unavailable ? missingHint : undefined}
	{layout}
>
	{#snippet control({ describedBy })}
		<ChipInput
			id={inputId}
			readonly
			value={shown ? value : MASK}
			autocomplete="off"
			spellcheck={false}
			aria-busy={source.pending}
			aria-describedby={describedBy}
			endAdornment={controls}
			class="font-mono [&_input]:text-ellipsis [&_input]:text-(--text-muted)"
		/>
	{/snippet}
</FieldFrame>
