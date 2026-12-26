<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
export interface EnvironmentTarget {
	projectId: string;
	environmentId: string;
}

interface EnvironmentTargetFieldsProps extends EnvironmentTarget {
	projectLabel?: string;
	environmentLabel?: string;
	noneLabel?: string;
	excludedEnvironmentId?: string;
	error?: string | null;
	onChange: (target: EnvironmentTarget) => void;
}

const NO_PROJECT = '';
const NO_ENVIRONMENT = '';
const PROJECT_PLACEHOLDER = 'Select a project';
const ENVIRONMENT_PLACEHOLDER = 'Select an environment';
</script>

<script lang="ts">
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import { EnvironmentTargets } from '#lib/features/environments/state/environment-targets.svelte.ts';

let {
	projectId,
	environmentId,
	projectLabel = 'Project',
	environmentLabel = 'Environment',
	noneLabel,
	excludedEnvironmentId,
	error: targetError,
	onChange,
}: EnvironmentTargetFieldsProps = $props();

const projectFieldId = $props.id();
const environmentFieldId = `${projectFieldId}-environment`;
const projectErrorId = `${projectFieldId}-error`;
const errorId = `${environmentFieldId}-error`;
const projectError = $derived(projectId ? null : targetError);
const targets = new EnvironmentTargets(() => ({
	projectId,
	excludedEnvironmentId,
}));
const projectOptions = $derived(
	noneLabel
		? [{ value: NO_PROJECT, label: noneLabel }, ...targets.projects]
		: targets.projects
);
</script>

{#if targets.available}
	<ModalField
		label={projectLabel}
		for={projectFieldId}
		error={projectError}
		errorId={projectErrorId}
	>
		<ChipDropdown
			id={projectFieldId}
			aria-label={projectLabel}
			fullWidth
			searchable
			align="start"
			options={projectOptions}
			value={projectId}
			placeholder={PROJECT_PLACEHOLDER}
			aria-invalid={Boolean(projectError)}
			aria-describedby={projectError ? projectErrorId : undefined}
			onChange={(value: string) =>
				onChange({ projectId: value, environmentId: NO_ENVIRONMENT })}
		/>
	</ModalField>
	{#if projectId}
		<ModalField
			label={environmentLabel}
			for={environmentFieldId}
			error={targetError}
			{errorId}
		>
			<ChipDropdown
				id={environmentFieldId}
				aria-label={environmentLabel}
				fullWidth
				searchable
				align="start"
				options={targets.environments}
				value={environmentId}
				placeholder={ENVIRONMENT_PLACEHOLDER}
				aria-invalid={Boolean(targetError)}
				aria-describedby={targetError ? errorId : undefined}
				onChange={(value: string) =>
					onChange({ projectId, environmentId: value })}
			/>
		</ModalField>
	{/if}
{/if}
