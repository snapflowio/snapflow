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

export const SignupMode = {
	OPEN: 'open',
	WAITLIST: 'waitlist',
	CLOSED: 'closed',
} as const;

export type SignupMode = (typeof SignupMode)[keyof typeof SignupMode];

export const signupModeSchema = contract(
	'SignupMode',
	z.enum(SignupMode).meta({
		description:
			'Open lets anyone create an account; waitlist creates accounts that cannot sign in until an administrator approves them; closed refuses new accounts. People with a pending organization invitation always get in.',
	})
);
