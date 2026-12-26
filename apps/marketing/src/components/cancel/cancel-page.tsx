/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CANCELLATION_TOKEN_PARAMETER } from '@snapflow/schemas/billing/constants/consumer-statements.constants';
import { useEffect, useState } from 'react';
import { SITE_CONFIG } from '@/config/site';
import { LegalContentLayout } from '../legal/legal-content-layout';
import { ContractTerminationConfirm } from './contract-termination-confirm';
import { ContractTerminationRequest } from './contract-termination-request';

export function CancelPage() {
	const [token, setToken] = useState<string | null>(null);

	useEffect(() => {
		const url = new URL(window.location.href);
		const linkToken = url.searchParams.get(CANCELLATION_TOKEN_PARAMETER);
		if (linkToken === null) return;
		url.searchParams.delete(CANCELLATION_TOKEN_PARAMETER);
		window.history.replaceState(window.history.state, '', url);
		setToken(linkToken);
	}, []);

	return (
		<LegalContentLayout title="Cancel or withdraw from contract">
			<p>
				End your {SITE_CONFIG.NAME} contract here, without signing in. We send a
				link to the email address of your account; the contract ends when you
				use it. You then have time to export your data and withdraw your balance
				before the account is deleted.
			</p>
			{token ? (
				<ContractTerminationConfirm token={token} />
			) : (
				<ContractTerminationRequest />
			)}
		</LegalContentLayout>
	);
}
