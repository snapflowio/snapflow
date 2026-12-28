/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { VaultRequestError } from '../../common/utils/vault-client.util';
import {
	transitDecryptBatch,
	transitEncrypt,
	transitStableHmac,
} from '../../common/utils/vault-transit.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { TaxErrorCode } from '../constants/tax.constants';
import { normalizedTin } from '../utils/tax-profile.util';

@Injectable()
export class TinEncryptionService {
	constructor(private readonly config: TypedConfigService) {}

	encrypt(tin: string): Promise<string> {
		return this.vault(() => transitEncrypt(this.access(), this.key(), tin));
	}

	fingerprint(tin: string): Promise<string> {
		return this.vault(() =>
			transitStableHmac(
				this.access(),
				this.config.get('tax').tinFingerprintTransitKey,
				normalizedTin(tin)
			)
		);
	}

	async decryptMany(
		ciphertexts: readonly string[]
	): Promise<ReadonlyMap<string, string>> {
		const unique = [...new Set(ciphertexts)];
		const plaintexts = await this.vault(() =>
			transitDecryptBatch(this.access(), this.key(), unique)
		);
		return new Map(
			unique.map((ciphertext, index) => [ciphertext, plaintexts[index]])
		);
	}

	private access() {
		return { address: this.config.get('vault').proxyUrl };
	}

	private key(): string {
		return this.config.get('tax').tinTransitKey;
	}

	private async vault<Result>(run: () => Promise<Result>): Promise<Result> {
		try {
			return await run();
		} catch (error: unknown) {
			if (!(error instanceof VaultRequestError)) throw error;
			throw new ServiceUnavailableException(
				{
					code: TaxErrorCode.TIN_VAULT_UNAVAILABLE,
					message: `The taxpayer identification vault request failed (${error.status})`,
				},
				{ cause: error }
			);
		}
	}
}
