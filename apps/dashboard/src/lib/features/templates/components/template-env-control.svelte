<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const NAME_PLACEHOLDER = 'VARIABLE';
const VALUE_PLACEHOLDER = 'value';
const SECRET_PLACEHOLDER = 'secret value';
const KEEP_SECRET_PLACEHOLDER = 'leave empty to keep';
const SECRET_HINT =
	'Stored as organization secrets and never shown again. The app reads them as environment variables.';
const KEEP_SECRET_HINT = `${SECRET_HINT} Leave a value empty to keep it.`;

interface TemplateEnvControlProps {
	secret?: boolean;
	updating?: boolean;
	disabled?: boolean;
}
</script>

<script lang="ts">
import KeyValueField from '#lib/components/form/key-value-field.svelte';

let {
	secret = false,
	updating = false,
	disabled = false,
}: TemplateEnvControlProps = $props();
</script>

{#if secret}
	<KeyValueField
		label="Secret variables"
		keyPlaceholder={NAME_PLACEHOLDER}
		valuePlaceholder={updating ? KEEP_SECRET_PLACEHOLDER : SECRET_PLACEHOLDER}
		hint={updating ? KEEP_SECRET_HINT : SECRET_HINT}
		concealValues
		{disabled}
	/>
{:else}
	<KeyValueField
		label="Environment variables"
		keyPlaceholder={NAME_PLACEHOLDER}
		valuePlaceholder={VALUE_PLACEHOLDER}
		allowEnvFileImport
		{disabled}
	/>
{/if}
