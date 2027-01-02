<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import StatusBlock from '#lib/components/detail/status-block.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { supportsPasskeys } from '#lib/features/auth/lib/sign-in/passkey-support.ts';
import AskBillingManager from '#lib/features/billing/components/ask-billing-manager.svelte';
import type { TeamWalletState } from '#lib/features/wallet/state/team-wallet.svelte.ts';
import ArrowRight from '~icons/keyline-icons/arrow-right-two-tone';
import Wallet from '~icons/keyline-icons/wallet-two-tone';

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
				loading={wallet.creating}
				disabled={!passkeysSupported || !wallet.passkeysLoaded}
				disabledReason={passkeysSupported
					? null
					: 'Passkeys are not supported by this browser'}
				onclick={wallet.createWallet}
			>
				Create wallet
			</Chip>
		{:else}
			<AskBillingManager />
		{/if}
	{/snippet}
</StatusBlock>
