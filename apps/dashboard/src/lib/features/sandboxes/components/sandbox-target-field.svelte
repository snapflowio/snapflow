<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { firstFieldError } from '#lib/components/form/field-errors.ts';
import { useFieldContext } from '#lib/components/form/form-context.ts';
import EnvironmentTargetFields from '#lib/features/environments/components/environment-target-fields.svelte';
import { OUTSIDE_PROJECTS_LABEL } from '#lib/features/sandboxes/lib/sandbox-environment.ts';

interface SandboxTargetFieldProps {
	projectId: string;
	onProjectChange: (projectId: string) => void;
}

let { projectId, onProjectChange }: SandboxTargetFieldProps = $props();

const field = useFieldContext<string>();
</script>

<EnvironmentTargetFields
	{projectId}
	environmentId={field.state.value}
	noneLabel={OUTSIDE_PROJECTS_LABEL}
	error={firstFieldError(field.state.meta.errors)}
	onChange={(target) => {
		onProjectChange(target.projectId);
		field.handleChange(target.environmentId);
	}}
/>
