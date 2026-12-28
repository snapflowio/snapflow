/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ReactNode } from 'react';
import { ReceiptHeading } from '@/components/ui/receipt-heading';
import { META } from '@/lib/marketing-styles';

export const TERMINATION_TIME_FORMAT = new Intl.DateTimeFormat(undefined, {
	dateStyle: 'long',
	timeStyle: 'short',
});

interface TerminationReceiptProps {
	title: string;
	at: string;
	children: ReactNode;
}

export function TerminationReceipt({
	title,
	at,
	children,
}: TerminationReceiptProps) {
	return (
		<section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface-1 p-8 max-md:p-5">
			<ReceiptHeading>{title}</ReceiptHeading>
			<dl className="grid gap-2">
				<dt className={META}>Date and time</dt>
				<dd className="text-(--text-primary)">
					<time dateTime={at}>
						{TERMINATION_TIME_FORMAT.format(new Date(at))}
					</time>
				</dd>
			</dl>
			<p>{children}</p>
		</section>
	);
}
