/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';

export enum FingerprintKind {
	SMBIOS_UUID = 'smbios_uuid',
	BOARD_SERIAL = 'board_serial',
	DISK_SERIAL = 'disk_serial',
	DISK_WWID = 'disk_wwid',
	GPU_UUID = 'gpu_uuid',
}

export const fingerprintKindSchema = contract(
	'FingerprintKind',
	z.enum(FingerprintKind)
);
