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

export enum OnboardingGoal {
	DEPLOY = 'deploy',
	SANDBOXES = 'sandboxes',
	HOST = 'host',
}

export enum OnboardingStep {
	GOAL = 'goal',
	RUNTIME = 'runtime',
	FIRST_RUN = 'first-run',
	DONE = 'done',
}

export const onboardingGoalSchema = contract(
	'OnboardingGoal',
	z.enum(OnboardingGoal)
);

export const onboardingStepSchema = contract(
	'OnboardingStep',
	z.enum(OnboardingStep)
);
