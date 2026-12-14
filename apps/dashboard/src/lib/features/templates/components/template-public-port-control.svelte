<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Template } from '@snapflow/api-client';
import type { TemplatePublicPortTarget } from '#lib/features/templates/lib/template-public-ports.ts';

const ASSIGNED_PLACEHOLDER = 'Assigned automatically';

interface TemplatePublicPortControlProps {
	template: Pick<Template, 'exposures' | 'publicPortRanges'>;
	target: TemplatePublicPortTarget;
	disabled?: boolean;
}
</script>

<script lang="ts">
import TextField from '#lib/components/form/text-field.svelte';
import { templatePublicPortHint } from '#lib/features/templates/lib/template-public-ports.ts';

let {
	template,
	target,
	disabled = false,
}: TemplatePublicPortControlProps = $props();
</script>

<TextField
	label={`${target.exposure.label} public port`}
	hint={templatePublicPortHint(template, target)}
	inputmode="numeric"
	autocomplete="off"
	placeholder={ASSIGNED_PLACEHOLDER}
	{disabled}
/>
