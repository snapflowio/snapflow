/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { dateTimeCodec } from '@snapflow/schemas/common/fields/date-time.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { positiveInteger } from '../../common/dto/fields/number.field';
import { VOLUME_USAGE } from '../constants/billing.constants';

const machineVolumeReadingSchema = contract(
	'MachineVolumeReading',
	z.strictObject({
		volumeId: z.uuid(),
		sizeGiB: positiveInteger.meta({
			description: 'Size of the volume as the machine keeps it',
		}),
		sampledAt: dateTimeCodec.meta({
			description: 'When the machine saw the volume, to the millisecond',
		}),
		signature: z.string().nonempty().meta({
			description: 'Ed25519 signature encoded as unpadded base64url',
		}),
	})
);

export const machineVolumeReadingsSchema = contract(
	'MachineVolumeReadings',
	z.strictObject({
		readings: z
			.array(machineVolumeReadingSchema)
			.min(1)
			.max(VOLUME_USAGE.MAXIMUM_READINGS),
	})
);

export type MachineVolumeReadingsDto = z.output<
	typeof machineVolumeReadingsSchema
>;

export const acceptedMachineVolumeReadingsSchema = contract(
	'AcceptedMachineVolumeReadings',
	z.object({
		accepted: z.int().meta({
			description:
				'Readings of volumes billed on this machine; readings of other volumes are ignored',
		}),
	})
);

export type AcceptedMachineVolumeReadingsDto = z.input<
	typeof acceptedMachineVolumeReadingsSchema
>;
