/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	ContractTerminationKind,
	type ContractTerminationRequestReceipt,
	requestContractTermination,
} from '@snapflow/api-client';
import { CONTRACT_TERMINATION_VERIFICATION_ACTION } from '@snapflow/schemas/auth/constants/turnstile.constants';
import { type SubmitEvent, useRef, useState } from 'react';
import { buttonClass } from '@/components/ui/button';
import { ReceiptHeading } from '@/components/ui/receipt-heading';
import { SITE_CONFIG } from '@/config/site';
import { API_BASE_PATH } from '@/constants/abuse';
import {
	CONTRACT_TERMINATION_COPY,
	CONTRACT_TERMINATION_MESSAGE,
} from '@/constants/contract-termination';
import { useTurnstile } from '@/hooks/use-turnstile';
import { apiErrorMessage } from '@/lib/api-error';
import { FormError, TextField } from '../abuse/form-fields';
import { TerminationReceipt } from './termination-receipt';

const EMAIL_FIELD = 'email';

export function ContractTerminationRequest() {
	const [kind, setKind] = useState<ContractTerminationKind | null>(null);
	const returning = useRef(false);
	const [error, setError] = useState<string | null>(null);
	const [submitting, setSubmitting] = useState(false);
	const [receipt, setReceipt] =
		useState<ContractTerminationRequestReceipt | null>(null);
	const verification = useTurnstile({
		action: CONTRACT_TERMINATION_VERIFICATION_ACTION,
		enabled: kind !== null,
		unreachableMessage: CONTRACT_TERMINATION_MESSAGE.CONFIG_UNAVAILABLE,
	});

	async function submit(event: SubmitEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!kind) return;
		if (!verification.token) {
			if (verification.failure) verification.retry();
			setError(CONTRACT_TERMINATION_MESSAGE.VERIFICATION_PENDING);
			return;
		}
		setSubmitting(true);
		setError(null);
		try {
			const { data } = await requestContractTermination({
				baseUrl: API_BASE_PATH,
				body: {
					kind,
					email: String(
						new FormData(event.currentTarget).get(EMAIL_FIELD) ?? ''
					).trim(),
					humanVerificationToken: verification.token,
				},
			});
			setReceipt(data);
		} catch (failure) {
			setError(
				apiErrorMessage(failure, CONTRACT_TERMINATION_MESSAGE.REQUEST_FAILED)
			);
			verification.reset();
		} finally {
			setSubmitting(false);
		}
	}

	if (receipt) {
		return (
			<TerminationReceipt title="Check your email" at={receipt.requestedAt}>
				If the address belongs to a {SITE_CONFIG.NAME} account, we sent a link
				to confirm. The link works for a limited time.
			</TerminationReceipt>
		);
	}

	if (!kind) {
		return (
			<div className="flex flex-col gap-6">
				<FormError message={verification.failure} />
				<div
					ref={(element) => {
						if (returning.current) element?.querySelector('button')?.focus();
						returning.current = false;
					}}
					className="flex flex-wrap gap-4"
				>
					{Object.values(ContractTerminationKind).map((option) => (
						<button
							key={option}
							type="button"
							onClick={() => setKind(option)}
							className={buttonClass('paper', 'lg', 'w-fit')}
						>
							{CONTRACT_TERMINATION_COPY[option].start}
						</button>
					))}
				</div>
			</div>
		);
	}

	const copy = CONTRACT_TERMINATION_COPY[kind];
	return (
		<form onSubmit={submit} className="flex flex-col gap-8">
			<ReceiptHeading>{copy.title}</ReceiptHeading>
			<p>{copy.description}</p>
			<TextField
				label="Email address of your account"
				name={EMAIL_FIELD}
				type="email"
				autoComplete="email"
				required
			/>
			<div ref={verification.containerRef} className="min-h-16.25" />
			<FormError message={verification.failure ?? error} />
			<div className="flex flex-wrap gap-4">
				<button
					type="submit"
					disabled={submitting}
					className={buttonClass('primary', 'lg', 'w-fit disabled:cursor-wait')}
				>
					{copy.confirm}
				</button>
				<button
					type="button"
					disabled={submitting}
					onClick={() => {
						returning.current = true;
						setKind(null);
					}}
					className={buttonClass('paper', 'lg', 'w-fit')}
				>
					Back
				</button>
			</div>
		</form>
	);
}
