/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const LegalErrorCode = {
	LEGAL_DOCUMENT_VERSION_NOT_OFFERED: 'legal_document_version_not_offered',
	LEGAL_ACCEPTANCE_ORGANIZATION_INVALID:
		'legal_acceptance_organization_invalid',
	TERMS_ACCEPTANCE_REQUIRED: 'terms_acceptance_required',
	TERMS_ACCEPTANCE_IMPERSONATED: 'terms_acceptance_impersonated',
	CONSUMER_IMMEDIATE_PERFORMANCE_REQUIRED:
		'consumer_immediate_performance_required',
	CONTRACT_TERMINATION_LINK_INVALID: 'contract_termination_link_invalid',
	CONTRACT_TERMINATION_VERIFICATION_FAILED:
		'contract_termination_verification_failed',
} as const;

export type LegalErrorCode =
	(typeof LegalErrorCode)[keyof typeof LegalErrorCode];
