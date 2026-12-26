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
	STEPPER_RING,
	type StepperRing,
} from '#lib/components/stepper/stepper-layout.svelte';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { watch } from 'runed';
import { sandboxListQueryOptions } from '#lib/api/sandboxes/sandboxes.ts';
import { announcer } from '#lib/components/ui/announcer/announcer.svelte.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import CopyCodeButton from '#lib/components/ui/clipboard/copy-code-button.svelte';
import { ApiKeyCreation } from '#lib/features/organizations/state/api-key-creation.svelte.ts';
import { firstSandboxSnippet } from '#lib/features/sandboxes/lib/sandbox-connect.ts';
import type { OnboardingWizard } from '../state/onboarding-wizard.svelte.ts';
import OnboardingActions from './onboarding-actions.svelte';
import OnboardingTask from './onboarding-task.svelte';
import OnboardingTaskList from './onboarding-task-list.svelte';

const SNIPPET_LABEL = 'First sandbox code';

let { wizard }: { wizard: OnboardingWizard } = $props();

const sandboxes = createQuery(() => sandboxListQueryOptions({ limit: 1 }));
const first = $derived(sandboxes.data?.items[0]);
const snippet = firstSandboxSnippet(window.location.origin);
const creation = new ApiKeyCreation();
const sandboxRing: StepperRing = $derived(
	first ? STEPPER_RING.Done : STEPPER_RING.Current
);

watch(
	() => first?.name,
	(name) => {
		if (name) announcer.announce(`${name} is up`);
	},
	{ lazy: true }
);
</script>

<OnboardingTaskList label="First sandbox">
	<OnboardingTask
		ring={creation.created ? STEPPER_RING.Done : STEPPER_RING.Current}
		title="Create an API key"
		description="Copy the key into SNAPFLOW_API_KEY. It is shown once."
	>
		{#snippet action()}
			<Chip
				variant="secondary"
				size="compact"
				disabledReason={creation.disabledReason}
				onclick={() => void creation.show()}
			>
				Create key
			</Chip>
		{/snippet}
	</OnboardingTask>
	<OnboardingTask
		ring={sandboxRing}
		title={first ? `${first.name} is up` : 'Waiting for your first sandbox'}
		description={first
			? 'Your code reached Snapflow.'
			: 'Run the snippet below. The sandbox appears here.'}
	/>
</OnboardingTaskList>
<div class="relative">
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<!-- biome-ignore lint/a11y/useSemanticElements: the region is preformatted code -->
	<pre
		role="region"
		aria-label={SNIPPET_LABEL}
		tabindex={0}
		class="overflow-x-auto rounded-xl border border-border bg-bg p-4 pr-12 font-mono text-(--text-secondary) text-xs leading-relaxed outline-none focus-visible:focus-ring"
	><code
			>{snippet}</code
		></pre>
	<CopyCodeButton code={snippet} class="absolute top-2 right-2" />
</div>
<OnboardingActions back={wizard.back}>
	{#if !first}
		<Chip variant="ghost" onclick={wizard.next}>Do this later</Chip>
	{/if}
	<Chip variant={first ? 'primary' : 'secondary'} onclick={wizard.next}>
		Continue
	</Chip>
</OnboardingActions>
