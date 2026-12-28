<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { OnboardingGoal } from '@snapflow/api-client';
import type { OnboardingWizard } from '../state/onboarding-wizard.svelte.ts';
import DeployFirstRun from './deploy-first-run.svelte';
import HostFirstRun from './host-first-run.svelte';
import SandboxFirstRun from './sandbox-first-run.svelte';

let { wizard }: { wizard: OnboardingWizard } = $props();
</script>

{#if wizard.goal === OnboardingGoal.Host}
	<HostFirstRun {wizard} />
{:else if wizard.goal === OnboardingGoal.Sandboxes}
	<SandboxFirstRun {wizard} />
{:else}
	<DeployFirstRun {wizard} />
{/if}
