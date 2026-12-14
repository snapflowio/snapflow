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
import type { User } from '../entities/user.entity';

export const userSchema = contract(
	'User',
	z.object({
		id: z.string().meta({ description: 'User ID' }),
		name: z.string().meta({ description: 'User name' }),
		email: z.string().meta({ description: 'User email' }),
		emailVerified: z
			.boolean()
			.meta({ description: 'Whether the email address is verified' }),
		acceptedTermsVersion: z.string().nullable().meta({
			description:
				'Version of the Terms of Service the user accepted; null before any',
		}),
		createdAt: z.iso.datetime().meta({ description: 'Creation timestamp' }),
	})
);

export type UserDto = z.input<typeof userSchema>;

export function toUserDto(user: User): UserDto {
	return {
		id: user.id,
		name: user.name,
		email: user.email,
		emailVerified: user.emailVerified,
		acceptedTermsVersion: user.acceptedTermsVersion,
		createdAt: user.createdAt.toISOString(),
	};
}
