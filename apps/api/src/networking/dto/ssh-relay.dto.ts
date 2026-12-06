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
import { SSH_ACCESS_TOKEN_MAX_LENGTH } from '../constants/networking.constants';

export const resolveSshRelaySchema = contract(
	'ResolveSshRelayDto',
	z.strictObject({
		token: z.string().nonempty().max(SSH_ACCESS_TOKEN_MAX_LENGTH),
	})
);

export type ResolveSshRelayDto = z.output<typeof resolveSshRelaySchema>;

export const machineSshAccessSchema = contract(
	'MachineSshAccessDto',
	z.object({ sandboxId: z.string(), expiresAt: z.iso.datetime() })
);

export type MachineSshAccessDto = z.input<typeof machineSshAccessSchema>;
