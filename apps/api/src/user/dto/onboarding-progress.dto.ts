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
	onboardingGoalSchema,
	onboardingStepSchema,
} from '../enums/onboarding.enum';

export const onboardingProgressSchema = contract(
	'OnboardingProgress',
	z.strictObject({
		goal: onboardingGoalSchema.nullable().meta({
			description: 'What the user wants to do first; null until chosen',
		}),
		step: onboardingStepSchema.meta({
			description: 'The setup step the user is on',
		}),
	})
);

export type OnboardingProgressDto = z.output<typeof onboardingProgressSchema>;
