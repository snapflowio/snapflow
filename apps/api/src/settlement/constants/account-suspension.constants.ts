/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SuspensionReason } from '@snapflow/contracts/escrow';
import { AccountSuspensionReason } from '../enums/escrow/account-suspension-reason.enum';

export const COMPLIANCE_ROLE_FUNCTION = 'COMPLIANCE_ROLE';

export const ACCOUNT_SUSPENSION_REASON_VALUE = {
	[AccountSuspensionReason.FRAUD]: SuspensionReason.Fraud,
	[AccountSuspensionReason.UNAUTHORIZED_USE]: SuspensionReason.UnauthorizedUse,
} as const satisfies Record<AccountSuspensionReason, number>;

export const ACCOUNT_SUSPENSION_REASON_LABEL = {
	[AccountSuspensionReason.FRAUD]: 'suspected fraud',
	[AccountSuspensionReason.UNAUTHORIZED_USE]: 'suspected unauthorized use',
} as const satisfies Record<AccountSuspensionReason, string>;

export const AccountSuspensionErrorCode = {
	TEAM_WALLET_REQUIRED: 'account_suspension_team_wallet_required',
	SUSPENSION_USED: 'account_suspension_used',
	NOT_SUSPENDED: 'account_not_suspended',
	COMPLIANCE_SAFE_UNKNOWN: 'account_suspension_compliance_safe_unknown',
} as const;
