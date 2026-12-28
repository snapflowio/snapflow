<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { GitSourcePath } from '#lib/features/git-sources/lib/git-source-form.ts';
import type { GitSourceForm } from '#lib/features/git-sources/state/git-source-form.svelte.ts';

let { form, path }: { form: GitSourceForm; path: GitSourcePath } = $props();
</script>

<form.AppField name="path">
	{#snippet children(field)}
		<field.TextField
			label={path.label}
			monospace
			autocomplete="off"
			placeholder={path.fallback}
			hint={path.hint}
		/>
	{/snippet}
</form.AppField>
<form.AppField name="watchPaths">
	{#snippet children(field)}
		<field.TextareaField
			label="Watch paths"
			monospace
			spellcheck={false}
			placeholder="apps/web/**"
			hint="One pattern on each line. A push deploys only when it changes a matching file. Leave it empty to deploy on every push."
		/>
	{/snippet}
</form.AppField>
<form.AppField name="enableSubmodules">
	{#snippet children(field)}
		<field.SwitchField
			label="Submodules"
			description="Also download the submodules of the repository."
		/>
	{/snippet}
</form.AppField>
<form.AppField name="enableLfs">
	{#snippet children(field)}
		<field.SwitchField
			label="Git LFS"
			description="Also download the files stored in Git LFS."
		/>
	{/snippet}
</form.AppField>
