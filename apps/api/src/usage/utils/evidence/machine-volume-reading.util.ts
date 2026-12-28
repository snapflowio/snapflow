/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { MachineVolumeReading } from '../../entities/machine-volume-reading.entity';
import {
	frameSignatureFields,
	machineSignatureIsValid,
} from './machine-usage-signature.util';

const MACHINE_VOLUME_USAGE_SIGNATURE_DOMAIN = 'snapflow.machine-volume-usage';

export function machineVolumeReadingIsValid(
	publicKey: string,
	reading: Pick<
		MachineVolumeReading,
		'machineId' | 'volumeId' | 'sizeGiB' | 'sampledAt' | 'signature'
	>
): boolean {
	return machineSignatureIsValid(
		publicKey,
		frameSignatureFields([
			MACHINE_VOLUME_USAGE_SIGNATURE_DOMAIN,
			reading.machineId,
			reading.volumeId,
			reading.sizeGiB.toString(),
			reading.sampledAt.getTime().toString(),
		]),
		reading.signature
	);
}
