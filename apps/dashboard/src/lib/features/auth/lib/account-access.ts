/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SignupMode } from '@snapflow/api-client';
import { SnapflowError } from '#lib/api/errors/snapflow-error.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';

export const ACCOUNT_PENDING_APPROVAL = 'ACCOUNT_PENDING_APPROVAL';

export function isAwaitingApproval(code: string | null | undefined): boolean {
	return code === ACCOUNT_PENDING_APPROVAL;
}

export function isAwaitingApprovalError(error: unknown): boolean {
	return isAwaitingApproval(SnapflowError.fromUnknown(error).code);
}

export function signupClosedFor(
	mode: SignupMode,
	returnTo: string | null
): boolean {
	return (
		mode === SignupMode.Closed &&
		!returnTo?.startsWith(resolvePath(Path.INVITATIONS))
	);
}
