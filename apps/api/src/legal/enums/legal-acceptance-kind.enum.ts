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

export const LegalAcceptanceKind = {
	TERMS: 'terms',
	HOST_TERMS: 'host_terms',
	DPA: 'dpa',
	IMMEDIATE_PERFORMANCE_REQUEST: 'immediate_performance_request',
	ARBITRATION_OPT_OUT: 'arbitration_opt_out',
	AUTO_TOP_UP_CONSENT: 'auto_top_up_consent',
	CONTRACT_WITHDRAWAL: 'contract_withdrawal',
	CONTRACT_CANCELLATION: 'contract_cancellation',
} as const;

export type LegalAcceptanceKind =
	(typeof LegalAcceptanceKind)[keyof typeof LegalAcceptanceKind];

export const legalAcceptanceKindSchema = contract(
	'LegalAcceptanceKind',
	z.enum(LegalAcceptanceKind).meta({
		description:
			'What was accepted or declared: the Terms of Service, the Host Terms, the data processing agreement, a request for immediate performance, an arbitration opt-out, consent to automatic top-ups, or a withdrawal from or cancellation of the contract',
	})
);
