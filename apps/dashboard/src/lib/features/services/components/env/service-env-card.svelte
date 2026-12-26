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
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import type { ServiceEnvEditor } from '#lib/features/services/state/service-env-editor.svelte.ts';
import type { EnvTab } from './env-card.svelte';

interface ServiceEnvCardProps {
	detail: ServiceDetail;
	editor: ServiceEnvEditor;
	buildTabs?: readonly EnvTab[];
	children?: Snippet;
}

const VARIABLES_TAB = 'variables';
const VARIABLES_DESCRIPTION =
	'Enter one KEY=value on each line, or switch to the table view.';
const REFERENCE_DESCRIPTION =
	'Use shared project and environment variables, or another variable of this service, inside a value.';
const REFERENCE_EXAMPLE = `API_URL=${envReference(EnvScope.Environment, 'API_URL')}`;
</script>

<script lang="ts">
import {
	EnvScope,
	envReference,
} from '#lib/components/env-editor/env-completion.ts';
import EnvReferences from '#lib/components/env-editor/env-references.svelte';
import { appliesNote } from '#lib/features/services/lib/service-settings.ts';
import EnvCard from './env-card.svelte';

let {
	detail,
	editor,
	buildTabs = [],
	children: notes,
}: ServiceEnvCardProps = $props();
</script>

<EnvCard
	title="Environment variables"
	tabs={[
		{
			value: VARIABLES_TAB,
			label: 'Variables',
			description: VARIABLES_DESCRIPTION,
			note: appliesNote(detail.kind),
			editor,
		},
		...buildTabs,
	]}
	references={detail.envReferences}
>
	{#snippet children(activeEditor)}
		{@render notes?.()}
		<EnvReferences
			editor={activeEditor}
			reference={REFERENCE_EXAMPLE}
			referenceDescription={REFERENCE_DESCRIPTION}
			sources={detail.envReferences}
		/>
	{/snippet}
</EnvCard>
