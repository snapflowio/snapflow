/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	RecoveryStatus,
	type TeamWallet,
	type TeamWalletOwner,
	TeamWalletOwnerStatus,
} from '@snapflow/api-client';
import type { PreparedWalletCall } from '@snapflow/sdk';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { type Address, getAddress } from 'viem';
import {
	addPasskeyMutationOptions,
	passkeysQueryOptions,
} from '#lib/api/account/passkeys.ts';
import { ClientErrorCode } from '#lib/api/errors/error-catalog.ts';
import { SnapflowError } from '#lib/api/errors/snapflow-error.ts';
import { getPublicConfig } from '#lib/api/public-config.ts';
import {
	type EscrowFunder,
	safeEscrowFunder,
} from '#lib/api/settlement/escrow-writes.ts';
import type { WalletSigning } from '#lib/api/settlement/team-wallet.ts';
import {
	ensureTeamWalletMutationOptions,
	requestTeamWalletKeyMutationOptions,
	teamWalletQueryOptions,
} from '#lib/api/settlement/team-wallet-queries.ts';
import { approveWalletFee } from '#lib/features/wallet/lib/wallet-fee-approval.ts';
import {
	myOwners,
	passkeySigner,
	signingPasskeys,
} from '#lib/features/wallet/lib/wallet-signer.ts';
import { WalletRelayProgress } from '#lib/features/wallet/state/wallet-relay-progress.svelte.ts';
import { usdcBalanceQueryOptions } from '#lib/integrations/wallet/usdc-balance.ts';
import { settlementWallets } from '#lib/integrations/wallet/wallet-config.ts';

const WALLET_PASSKEY_NAME = 'Snapflow wallet';

export const MemberKeyState = {
	None: 'none',
	Pending: 'pending',
	Active: 'active',
	Removing: 'removing',
} as const;

export type MemberKeyState =
	(typeof MemberKeyState)[keyof typeof MemberKeyState];

function memberKeyState(owners: readonly TeamWalletOwner[]): MemberKeyState {
	if (owners.some((owner) => owner.status === TeamWalletOwnerStatus.Active)) {
		return MemberKeyState.Active;
	}
	if (
		owners.some((owner) => owner.status === TeamWalletOwnerStatus.PendingAdd)
	) {
		return MemberKeyState.Pending;
	}
	return owners.some(
		(owner) => owner.status === TeamWalletOwnerStatus.PendingRemoval
	)
		? MemberKeyState.Removing
		: MemberKeyState.None;
}

export class TeamWalletState {
	readonly #config = getPublicConfig();
	readonly settlement = this.#config.settlement;
	readonly query = createQuery(() => teamWalletQueryOptions());
	readonly passkeysQuery = createQuery(() => passkeysQueryOptions());
	readonly #ensure = createMutation(() => ensureTeamWalletMutationOptions());
	readonly #addPasskey = createMutation(() => addPasskeyMutationOptions());
	readonly #requestKey = createMutation(() =>
		requestTeamWalletKeyMutationOptions()
	);
	approvals = $state(0);
	readonly confirmFee = async (
		prepared: PreparedWalletCall
	): Promise<boolean> => {
		const approved = await approveWalletFee(prepared, this.settlement);
		if (approved) this.approvals += 1;
		return approved;
	};
	readonly relay = new WalletRelayProgress(
		this.settlement.chainId,
		this.confirmFee
	);

	readonly wallet: TeamWallet | null = $derived(this.query.data ?? null);
	readonly address: Address | null = $derived(
		this.wallet ? getAddress(this.wallet.safeAddress) : null
	);
	readonly balance = createQuery(() =>
		usdcBalanceQueryOptions(this.settlement, this.address)
	);
	readonly passkeys = $derived(this.passkeysQuery.data ?? []);
	readonly passkeysLoaded = $derived(this.passkeysQuery.data !== undefined);
	readonly mine: readonly TeamWalletOwner[] = $derived(
		this.wallet ? myOwners(this.wallet) : []
	);
	readonly keyState: MemberKeyState = $derived(memberKeyState(this.mine));
	readonly #signers = $derived(
		this.wallet ? signingPasskeys(this.wallet, this.passkeys) : []
	);
	readonly signing: WalletSigning | null = $derived(
		this.wallet && this.#signers.length > 0
			? {
					signer: passkeySigner(this.#signers, this.#config.passkeyRpId),
					target: {
						chainId: this.settlement.chainId,
						safeAddress: this.wallet.safeAddress,
					},
				}
			: null
	);
	readonly recoveryActive = $derived(
		this.wallet?.recoveryStatus === RecoveryStatus.Active
	);
	readonly creating = $derived(
		this.#ensure.isPending || this.#addPasskey.isPending
	);
	readonly requesting = $derived(
		this.#requestKey.isPending || this.#addPasskey.isPending
	);

	createWallet = (): void => {
		if (!this.passkeysLoaded) return;
		if (this.passkeys.length > 0) {
			this.#ensure.mutate();
			return;
		}
		this.#addPasskey.mutate(WALLET_PASSKEY_NAME, {
			onSuccess: () => this.#ensure.mutate(),
		});
	};

	requestKey = (): void => {
		if (!this.passkeysLoaded) return;
		if (this.passkeys.length > 0) {
			this.#requestKey.mutate(undefined);
			return;
		}
		this.#addPasskey.mutate(WALLET_PASSKEY_NAME, {
			onSuccess: (added) => this.#requestKey.mutate(added.id),
		});
	};

	escrowFunder = async (): Promise<EscrowFunder> => {
		if (!this.signing) {
			throw new SnapflowError('', {
				code: ClientErrorCode.WALLET_PASSKEY_MISSING,
			});
		}
		const funder = await safeEscrowFunder(
			this.signing.signer,
			settlementWallets(this.settlement).publicClient,
			{ confirmFee: this.relay.confirmFee, onSubmitted: this.relay.submitted }
		);
		return { ...funder, executor: this.relay.tracked(funder.executor) };
	};
}
