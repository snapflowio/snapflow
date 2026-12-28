/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomBytes } from 'node:crypto';
import { isIP } from 'node:net';
import { domainToASCII } from 'node:url';
import { GENERATED_DOMAIN } from '@snapflow/schemas/domain/constants/domain.constants';
import { registrableDomain } from '../../common/utils/registrable-domain.util';
import { NETWORKING_LIMITS } from '../../networking/constants/networking.constants';
import type { DomainVerificationRecord } from '../../networking/types/networking.types';
import { DOMAIN_OWNERSHIP_RECORD } from '../constants/domain.constants';
import type { Domain } from '../entities/domain.entity';
import { DOMAIN_ERRORS } from '../exceptions/domain.exception';

const DNS_LABEL_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const TRAILING_DOT_PATTERN = /\.$/;
const HEX_ENCODING = 'hex';
const HEX_PATTERN = /^[0-9a-f]+$/;
const LABEL_SEPARATOR = '.';

export type OwnershipClaim = Pick<Domain, 'host' | 'ownershipToken'>;

export function ownershipRecord(
	claim: OwnershipClaim
): DomainVerificationRecord {
	return {
		type: 'TXT',
		name: `${DOMAIN_OWNERSHIP_RECORD.namePrefix}${claim.host}`,
		value: `${DOMAIN_OWNERSHIP_RECORD.valuePrefix}${claim.ownershipToken ?? ''}`,
	};
}

export function normalizeHost(input: string): string {
	const trimmed = input.trim().replace(TRAILING_DOT_PATTERN, '');
	const host = domainToASCII(trimmed).toLowerCase();
	if (
		!host ||
		host.length > NETWORKING_LIMITS.maximumHostnameLength ||
		isIP(host) !== 0 ||
		!host.includes(LABEL_SEPARATOR) ||
		host.split(LABEL_SEPARATOR).some((label) => !DNS_LABEL_PATTERN.test(label))
	) {
		throw DOMAIN_ERRORS.hostInvalid();
	}
	return host;
}

export function isUnderDomain(host: string, domain: string): boolean {
	return host === domain || host.endsWith(`${LABEL_SEPARATOR}${domain}`);
}

export function assertCustomHost(
	host: string,
	reservedDomains: readonly string[]
): void {
	const site = registrableDomain(host);
	if (site === null) throw DOMAIN_ERRORS.hostInvalid();
	if (host === site) throw DOMAIN_ERRORS.apexNotSupported();
	if (reservedDomains.some((domain) => isUnderDomain(host, domain))) {
		throw DOMAIN_ERRORS.hostReserved();
	}
}

function generatedLabelPrefix(appName: string): string {
	return `${appName}${GENERATED_DOMAIN.SEPARATOR}`;
}

export function generateHost(appName: string, platformDomain: string): string {
	const hash = randomBytes(GENERATED_DOMAIN.HASH_BYTES).toString(HEX_ENCODING);
	return `${generatedLabelPrefix(appName)}${hash}${LABEL_SEPARATOR}${platformDomain}`;
}

export function isGeneratedHostOf(
	host: string,
	appName: string,
	platformDomain: string
): boolean {
	const suffix = `${LABEL_SEPARATOR}${platformDomain}`;
	if (!host.endsWith(suffix)) return false;
	const label = host.slice(0, -suffix.length);
	const prefix = generatedLabelPrefix(appName);
	const hash = label.slice(prefix.length);
	return (
		label.startsWith(prefix) &&
		hash.length === GENERATED_DOMAIN.HASH_BYTES * 2 &&
		HEX_PATTERN.test(hash)
	);
}
