<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { provideModalContext } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import TermsUpdateGate from '#lib/features/legal/components/terms-update-gate.svelte';
import OnboardingView from '#lib/features/onboarding/components/onboarding-view.svelte';
import {
	OrganizationPermission,
	setOrganizationPermission,
} from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { WalletProvisioning } from '#lib/features/wallet/state/wallet-provisioning.svelte.ts';
import type { PageProps } from './$types';

let { data }: PageProps = $props();

const auth = getAuth();
setOrganizationPermission(new OrganizationPermission());
new WalletProvisioning();
provideModalContext();
</script>

<svelte:head><title>Set up · Snapflow</title></svelte:head>

{#if auth.userReady}
	<TermsUpdateGate>
		<OnboardingView onboarding={data.onboarding} goal={data.goal} />
	</TermsUpdateGate>
{/if}
