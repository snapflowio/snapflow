/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type ContractTermination,
	confirmContractTermination,
} from '@snapflow/api-client';
import { useState } from 'react';
import { buttonClass } from '@/components/ui/button';
import { API_BASE_PATH } from '@/constants/abuse';
import {
	CONTRACT_TERMINATION_COPY,
	CONTRACT_TERMINATION_MESSAGE,
} from '@/constants/contract-termination';
import { Path } from '@/constants/paths';
import { apiErrorMessage } from '@/lib/api-error';
import { FormError } from '../abuse/form-fields';
import { ContractTerminationRequest } from './contract-termination-request';
import {
	TERMINATION_TIME_FORMAT,
	TerminationReceipt,
} from './termination-receipt';

interface ContractTerminationConfirmProps {
	token: string;
}

export function ContractTerminationConfirm({
	token,
}: ContractTerminationConfirmProps) {
	const [error, setError] = useState<string | null>(null);
	const [submitting, setSubmitting] = useState(false);
	const [result, setResult] = useState<ContractTermination | null>(null);

	async function confirm() {
		setSubmitting(true);
		try {
			const { data } = await confirmContractTermination({
				baseUrl: API_BASE_PATH,
				body: { token },
			});
			setResult(data);
		} catch (failure) {
			setError(
				apiErrorMessage(failure, CONTRACT_TERMINATION_MESSAGE.CONFIRM_FAILED)
			);
		} finally {
			setSubmitting(false);
		}
	}

	if (result) {
		return (
			<TerminationReceipt
				title={CONTRACT_TERMINATION_COPY[result.kind].recorded}
				at={result.confirmedAt}
			>
				Compute in the organizations where you are the only owner is being
				stopped. Organizations with another owner keep running. We are sending
				an acknowledgement by email. Sign in to export your data and withdraw
				your balance until{' '}
				{TERMINATION_TIME_FORMAT.format(new Date(result.exportUntil))}. The
				account is deleted after that, once no balance or other money is left in
				it. <a href={Path.DASHBOARD_LOGIN}>Sign in</a>
			</TerminationReceipt>
		);
	}

	return (
		<div className="flex flex-col gap-6">
			<p>
				Use the button to end the contract now. This stops all compute in the
				organizations where you are the only owner. Organizations with another
				owner keep running.
			</p>
			<FormError message={error} />
			<button
				type="button"
				disabled={submitting}
				onClick={confirm}
				className={buttonClass('primary', 'lg', 'w-fit disabled:cursor-wait')}
			>
				End the contract now
			</button>
			{error ? <ContractTerminationRequest /> : null}
		</div>
	);
}
