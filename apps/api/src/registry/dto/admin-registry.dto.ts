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
import {
	platformRegistryUrl,
	registryImagePrefix,
	registryName,
	registryPassword,
	registryUsername,
} from './fields/registry.field';

const adminRegistryFields = z.strictObject({
	registryName,
	registryUrl: platformRegistryUrl,
	username: registryUsername,
	password: registryPassword.nonempty(),
	imagePrefix: registryImagePrefix,
});

export const adminCreateRegistrySchema = contract(
	'AdminCreateRegistry',
	adminRegistryFields
);

export type AdminCreateRegistryDto = z.output<typeof adminCreateRegistrySchema>;

export const adminUpdateRegistrySchema = contract(
	'AdminUpdateRegistry',
	adminRegistryFields.extend({
		password: registryPassword
			.nonempty()
			.optional()
			.meta({ description: 'New password; omit to keep it' }),
	})
);

export type AdminUpdateRegistryDto = z.output<typeof adminUpdateRegistrySchema>;
