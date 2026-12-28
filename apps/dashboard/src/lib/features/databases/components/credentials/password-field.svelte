<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { DatabaseEngine } from '@snapflow/api-client';

interface PasswordFieldProps {
	label: string;
	engine: DatabaseEngine;
}
</script>

<script lang="ts">
import { useFieldContext } from '#lib/components/form/form-context.ts';
import TextField from '#lib/components/form/text-field.svelte';
import { announcer } from '#lib/components/ui/announcer/announcer.svelte.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import {
	generateDatabasePassword,
	passwordHint,
} from '#lib/features/databases/lib/database-forms.ts';

let { label, engine }: PasswordFieldProps = $props();

const field = useFieldContext<string>();

function generatePassword(): void {
	field.handleChange(generateDatabasePassword());
	announcer.announce(`${label} generated`);
}
</script>

{#snippet generate()}
	<Chip
		variant="ghost"
		size="compact"
		class="-my-2 -mr-2"
		aria-label={`Generate a new value for ${label}`}
		onclick={generatePassword}
	>
		Generate
	</Chip>
{/snippet}

<TextField
	{label}
	secret
	monospace
	autocomplete="new-password"
	labelExtra={generate}
	hint={passwordHint(engine)}
/>
