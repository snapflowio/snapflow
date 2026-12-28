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
import {
	onboardingGoalSchema,
	onboardingStepSchema,
} from '../enums/onboarding.enum';

export const userOnboardingSchema = contract(
	'UserOnboarding',
	z.object({
		goal: onboardingGoalSchema.nullable().meta({
			description: 'What the user wants to do first; null until chosen',
		}),
		step: onboardingStepSchema.nullable().meta({
			description: 'The setup step the user reached; null before setup starts',
		}),
		completedAt: z.iso.datetime().nullable().meta({
			description:
				'When the user finished or skipped setup; null while pending',
		}),
	})
);

export const userSchema = contract(
	'User',
	z.object({
		id: z.string().meta({ description: 'User ID' }),
		name: z.string().meta({ description: 'User name' }),
		email: z.string().meta({ description: 'User email' }),
		emailVerified: z
			.boolean()
			.meta({ description: 'Whether the email address is verified' }),
		onboarding: userOnboardingSchema,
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
		onboarding: {
			goal: user.onboardingGoal,
			step: user.onboardingStep,
			completedAt: user.onboardingCompletedAt?.toISOString() ?? null,
		},
		createdAt: user.createdAt.toISOString(),
	};
}
