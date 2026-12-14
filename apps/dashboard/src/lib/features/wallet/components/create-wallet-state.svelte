<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import ArrowRight from '@lucide/svelte/icons/arrow-right';
import Wallet from '@lucide/svelte/icons/wallet';
import StatusBlock from '#lib/components/detail/status-block.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { supportsPasskeys } from '#lib/features/auth/lib/sign-in/passkey-support.ts';
import AskBillingManager from '#lib/features/billing/components/ask-billing-manager.svelte';
import type { TeamWalletState } from '#lib/features/wallet/state/team-wallet.svelte.ts';

interface CreateWalletStateProps {
	wallet: TeamWalletState;
	canCreate: boolean;
}

let { wallet, canCreate }: CreateWalletStateProps = $props();

const passkeysSupported = supportsPasskeys();
</script>

<StatusBlock
	icon={Wallet}
	tone="neutral"
	title="Create the team wallet"
	description="A self-custodial USDC wallet for your team, owned by the passkeys of the members you approve."
	class="py-12"
>
	{#snippet actions()}
		{#if canCreate}
			<Chip
				variant="primary"
				rightIcon={ArrowRight}
				disabled={!passkeysSupported ||
					!wallet.passkeysLoaded ||
					wallet.creating}
				disabledReason={passkeysSupported
					? null
					: 'Passkeys are not supported by this browser'}
				onclick={wallet.createWallet}
			>
				{wallet.creating ? 'Waiting for passkey...' : 'Create wallet'}
			</Chip>
		{:else}
			<AskBillingManager />
		{/if}
	{/snippet}
</StatusBlock>
