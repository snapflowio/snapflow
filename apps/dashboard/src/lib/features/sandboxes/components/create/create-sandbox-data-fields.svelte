<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import {
	EnvScope,
	envReference,
} from '#lib/components/env-editor/env-completion.ts';

const REFERENCE_EXAMPLE = `API_URL=${envReference(EnvScope.Environment, 'API_URL')}`;
// biome-ignore lint/suspicious/noTemplateCurlyInString: dotenv reference syntax, not a template
const SECRET_REFERENCE = '${{secret.NAME}}';
const REFERENCE_DESCRIPTION = `Use shared project and environment variables inside a value, or a secret with ${SECRET_REFERENCE}. Values are read once, when the sandbox is created.`;
</script>

<script lang="ts">
import EnvReferences from '#lib/components/env-editor/env-references.svelte';
import { filledRows } from '#lib/components/form/key-value-rows.ts';
import { secretsHint } from '#lib/features/sandboxes/lib/sandbox-secrets.ts';
import type { SandboxCreation } from '#lib/features/sandboxes/state/sandbox-creation.svelte.ts';

let { creation }: { creation: SandboxCreation } = $props();

const form = $derived(creation.form);
const volumesHint = $derived(
	creation.availableVolumes.length > 0
		? `Mount a volume by name at a path. Available: ${creation.availableVolumes.map(({ name }) => name).join(', ')}.`
		: 'No ready volumes yet.'
);

function insertReference(reference: string): void {
	form.setFieldValue('environment', (rows) => [
		...filledRows(rows),
		{ key: '', value: reference },
	]);
}
</script>

<form.AppField name="environment">
	{#snippet children(field)}
		<field.KeyValueField
			allowEnvFileImport
			label="Environment variables"
			keyPlaceholder="VARIABLE"
			valuePlaceholder="value"
		/>
	{/snippet}
</form.AppField>
{#if creation.envReferences}
	<EnvReferences
		editor={{ readOnly: false, insertAtCursor: insertReference }}
		reference={REFERENCE_EXAMPLE}
		referenceDescription={REFERENCE_DESCRIPTION}
		sources={creation.envReferences}
	/>
{/if}
<form.AppField name="secretBindings">
	{#snippet children(field)}
		<field.KeyValueField
			label="Secret variables"
			keyPlaceholder="VARIABLE"
			valuePlaceholder="secret name"
			hint={secretsHint(creation.secrets)}
		/>
	{/snippet}
</form.AppField>
<form.AppField name="volumeMounts">
	{#snippet children(field)}
		<field.KeyValueField
			label="Volumes"
			keyPlaceholder="volume name"
			valuePlaceholder="/mount/path"
			hint={volumesHint}
		/>
	{/snippet}
</form.AppField>
<form.AppField name="labels">
	{#snippet children(field)}
		<field.KeyValueField
			label="Labels"
			keyPlaceholder="label"
			valuePlaceholder="value"
		/>
	{/snippet}
</form.AppField>
