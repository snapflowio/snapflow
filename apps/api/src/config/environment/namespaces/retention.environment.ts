/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MINIMUM_FINANCIAL_RECORD_RETENTION_DAYS,
	MINIMUM_LEGAL_ACCEPTANCE_RETENTION_DAYS,
} from '../../constants/retention-environment.constants';
import {
	integerAtLeastText,
	positiveIntegerText,
} from '../utils/environment-schemas.util';
import {
	defineEnvironment,
	environmentVariable,
} from '../utils/environment-variable.util';

export const retentionEnvironment = defineEnvironment(
	{
		title: 'Data retention',
		description:
			'How long personal and financial data is kept before the hourly retention jobs delete, scrub or truncate it',
	},
	{
		EXPIRED_INVITATION_RETENTION_DAYS: environmentVariable(
			positiveIntegerText().prefault('30'),
			{
				description:
					'Days after an invitation expires before it is deleted with the invitee email.',
			}
		),
		PENDING_USER_RETENTION_DAYS: environmentVariable(
			positiveIntegerText().prefault('365'),
			{
				description:
					'Days after sign-up before a waitlisted account that was never admitted or rejected is deleted; a reminder email goes out 30 days before.',
			}
		),
		REJECTED_USER_RETENTION_DAYS: environmentVariable(
			positiveIntegerText().prefault('90'),
			{
				description:
					'Days after a waitlist rejection before the rejected account is deleted.',
			}
		),
		MACHINE_PUBLIC_ADDRESS_RETENTION_DAYS: environmentVariable(
			positiveIntegerText().prefault('180'),
			{
				description:
					'Days after a machine last reported a public IP address before that address is forgotten; ISP complaints older than this can no longer be matched to the machine.',
			}
		),
		IP_TRUNCATION_DAYS: environmentVariable(
			positiveIntegerText().prefault('30'),
			{
				description:
					'Days after an audit event or sign-in session is recorded before its IP address is truncated to the IPv4 /24 or IPv6 /48 network.',
			}
		),
		AUDIT_LOG_RETENTION_DAYS: environmentVariable(
			positiveIntegerText().prefault('365'),
			{
				description: 'Days an audit log entry is kept before it is deleted.',
			}
		),
		ABUSE_CASE_RETENTION_DAYS: environmentVariable(
			positiveIntegerText().prefault('1095'),
			{
				description:
					'Days after an abuse case or report closes before reporter and counter-notifier identities are scrubbed, report text and evidence deleted, and only the case statistics kept.',
			}
		),
		WORKLOAD_CONNECTION_RECORD_RETENTION_DAYS: environmentVariable(
			positiveIntegerText().prefault('30'),
			{
				description:
					'Days a workload connection record is kept for abuse and ISP complaint matching before it is deleted.',
			}
		),
		FINANCIAL_RECORD_RETENTION_DAYS: environmentVariable(
			integerAtLeastText(MINIMUM_FINANCIAL_RECORD_RETENTION_DAYS).prefault(
				String(MINIMUM_FINANCIAL_RECORD_RETENTION_DAYS)
			),
			{
				description: `Days receipts, ledger entries, line items, charges, settlements, wallet transactions and the VAT evidence of charged customers are kept before they are deleted, after first unlinking the wallet addresses of organizations deleted that long ago. Records that are still open (unsettled charges, unpaid refunds, balances not withdrawn) are kept until they close. At least ${MINIMUM_FINANCIAL_RECORD_RETENTION_DAYS} (10 years, the EU OSS record period); a lower value stops the API at start.`,
			}
		),
		LEGAL_ACCEPTANCE_RETENTION_DAYS: environmentVariable(
			integerAtLeastText(MINIMUM_LEGAL_ACCEPTANCE_RETENTION_DAYS).prefault(
				String(MINIMUM_LEGAL_ACCEPTANCE_RETENTION_DAYS)
			),
			{
				description: `Days after an account is deleted before its acceptance records (Terms, Host Terms, DPA, consents, withdrawals and cancellations) are deleted; records tied to an organization that still exists are kept until it is deleted that long ago. Covers the longest limitation period for contract claims in the countries served. At least ${MINIMUM_LEGAL_ACCEPTANCE_RETENTION_DAYS} (6 years); a lower value stops the API at start.`,
			}
		),
		DELETED_ORGANIZATION_RETENTION_DAYS: environmentVariable(
			positiveIntegerText().prefault('30'),
			{
				description:
					'Days after an organization is deleted before its name, logo, metadata and host profile text are scrubbed and its billing profile is reduced: an organization that was never charged loses the profile, a charged one keeps only the VAT evidence (customer type, country, region, declaration and VAT number check) for the financial record period and loses the name of a consumer and the address.',
			}
		),
	}
);
