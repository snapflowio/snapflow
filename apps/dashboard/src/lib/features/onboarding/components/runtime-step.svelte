<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import type { OnboardingWizard } from '../state/onboarding-wizard.svelte.ts';
import ConnectMachinePanel from './connect-machine-panel.svelte';
import MarketplacePanel from './marketplace-panel.svelte';
import OnboardingActions from './onboarding-actions.svelte';

let { wizard }: { wizard: OnboardingWizard } = $props();
</script>

{#if wizard.hosting}
	<ConnectMachinePanel />
{:else}
	<MarketplacePanel />
{/if}
<OnboardingActions back={wizard.back}>
	<Chip variant="primary" onclick={wizard.next}>Continue</Chip>
</OnboardingActions>
