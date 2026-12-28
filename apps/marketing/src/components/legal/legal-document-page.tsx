/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { LegalDocumentPageProps } from '@/lib/legal-documents';
import { LegalContentLayout } from './legal-content-layout';

const LINK = 'text-accent underline underline-offset-4';

export function LegalDocumentPage({
	title,
	effectiveAt,
	effectiveOn,
	historyHref,
	html,
	next,
}: LegalDocumentPageProps) {
	return (
		<LegalContentLayout
			title={title}
			html={html}
			meta={
				<>
					<p>
						Effective <time dateTime={effectiveAt}>{effectiveOn}</time> ·{' '}
						<a className={LINK} href={historyHref}>
							Version history
						</a>
					</p>
					{next && (
						<p>
							A new version applies from {next.effectiveOn}.{' '}
							<a className={LINK} href={next.href}>
								Read the new version
							</a>
						</p>
					)}
				</>
			}
		/>
	);
}
