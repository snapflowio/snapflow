/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Passkey } from '@better-auth/passkey/client';
import {
	type TeamWallet,
	type TeamWalletOwner,
	TeamWalletOwnerStatus,
} from '@snapflow/api-client';
import { browserPasskeySigner, type PasskeySigner } from '@snapflow/sdk';
import { base64UrlToBytes } from '#lib/utils/base64url.ts';

const PUBLIC_KEY_CREDENTIAL_TYPE = 'public-key';

export function myOwners(wallet: TeamWallet): readonly TeamWalletOwner[] {
	return wallet.owners.filter(
		(owner) => owner.mine && owner.status !== TeamWalletOwnerStatus.Removed
	);
}

export function signingPasskeys(
	wallet: TeamWallet,
	passkeys: readonly Passkey[]
): readonly Passkey[] {
	const active = new Set(
		myOwners(wallet)
			.filter((owner) => owner.status === TeamWalletOwnerStatus.Active)
			.map((owner) => owner.passkeyId)
	);
	return passkeys.filter((passkey) => active.has(passkey.id));
}

export function lastActiveKey(wallet: TeamWallet, passkeyId: string): boolean {
	const active = wallet.owners.filter(
		(owner) => owner.status === TeamWalletOwnerStatus.Active
	);
	return active.length === 1 && active[0]?.passkeyId === passkeyId;
}

export function passkeySigner(
	passkeys: readonly Passkey[],
	rpId: string
): PasskeySigner {
	return browserPasskeySigner({
		passkeyIds: new Map(
			passkeys.map((passkey) => [passkey.credentialID, passkey.id])
		),
		publicKey: {
			rpId,
			allowCredentials: passkeys.map((passkey) => ({
				type: PUBLIC_KEY_CREDENTIAL_TYPE,
				id: base64UrlToBytes(passkey.credentialID),
			})),
		},
	});
}
