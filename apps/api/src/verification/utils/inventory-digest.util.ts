/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { HostInventory } from '../../machine/dto/contract/benchmark-result.dto';
import { FingerprintKind } from '../enums/fingerprint-kind.enum';
import { sha256 } from './nonce-stream.util';

const COMPONENT_SEPARATOR = ':';
const ENTRY_SEPARATOR = '\n';

export interface FingerprintDigest {
	kind: FingerprintKind;
	valueDigest: string;
}

export function hexDigest(value: string): string {
	return sha256(Buffer.from(value, 'utf8')).toString('hex');
}

function inventoryDigest(components: readonly FingerprintDigest[]): string {
	return hexDigest(
		components
			.map(
				({ kind, valueDigest }) => `${kind}${COMPONENT_SEPARATOR}${valueDigest}`
			)
			.sort()
			.join(ENTRY_SEPARATOR)
	);
}

export function verifiedFingerprints(
	inventory: HostInventory
): FingerprintDigest[] | null {
	const { components } = inventory;
	if (
		components.length === 0 ||
		inventoryDigest(components) !== inventory.inventoryDigest
	) {
		return null;
	}
	return components;
}
