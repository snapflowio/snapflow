/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { NODATA, NOTFOUND } from 'node:dns';
import { Resolver } from 'node:dns/promises';
import { Injectable } from '@nestjs/common';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { CUSTOM_DOMAIN_DNS_TRIES } from '../constants/custom-domain.constants';
import {
	type OwnershipClaim,
	ownershipRecord,
} from '../utils/custom-domain.util';

const MISSING_RECORD_CODES: ReadonlySet<string> = new Set([NODATA, NOTFOUND]);

function isMissingRecord(error: unknown): boolean {
	return (
		error instanceof Error &&
		'code' in error &&
		typeof error.code === 'string' &&
		MISSING_RECORD_CODES.has(error.code)
	);
}

@Injectable()
export class CustomDomainOwnershipService {
	private readonly resolver: Resolver;

	constructor(config: TypedConfigService) {
		this.resolver = new Resolver({
			timeout: config.get('cloudflareIngress.dnsTimeoutMilliseconds'),
			tries: CUSTOM_DOMAIN_DNS_TRIES,
		});
	}

	async published(claim: OwnershipClaim): Promise<boolean> {
		const expected = ownershipRecord(claim);
		try {
			const records = await this.resolver.resolveTxt(expected.name);
			return records.some((chunks) => chunks.join('') === expected.value);
		} catch (error) {
			if (isMissingRecord(error)) return false;
			throw error;
		}
	}
}
