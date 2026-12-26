/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DISPLAY, META, PAGE_CONTAINER } from '@/lib/marketing-styles';

export const LEGAL_CONTENT_ID = 'legal-content';

const PROSE =
	'max-w-180 space-y-8 text-base leading-[1.7] text-(--text-secondary) [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-4 [&_a]:rounded-sm hover:[&_a]:text-(--accent-soft) [&_code]:bg-surface-1 [&_code]:px-1 [&_code]:font-mono [&_h2]:mt-12 [&_h2]:mb-6 [&_h2]:font-medium [&_h2]:text-[clamp(1.75rem,4vw,2.75rem)] [&_h2]:leading-[1.15] [&_h2]:text-(--text-primary) [&_h3]:mt-8 [&_h3]:mb-4 [&_h3]:font-medium [&_h3]:text-2xl [&_h3]:text-(--text-primary) [&_li]:text-(--text-secondary) [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-6 [&_strong]:text-(--text-primary) [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6 [&_[data-table-scroll]]:overflow-x-auto [&_[data-table-scroll]]:rounded-2xl [&_[data-table-scroll]]:border [&_[data-table-scroll]]:border-border [&_[data-table-scroll]]:bg-surface-1 [&_table]:w-full [&_table]:min-w-160 [&_table]:border-collapse [&_table]:text-sm [&_table]:leading-5 [&_table]:tabular-nums [&_th]:h-12 [&_th]:bg-surface-3 [&_th]:px-4 [&_th]:py-3 [&_th]:text-left [&_th]:align-middle [&_th]:font-medium [&_th]:text-(--text-subtle) [&_td]:border-border [&_td]:border-t [&_td]:px-4 [&_td]:py-3 [&_td]:align-top [&_td]:text-(--text-primary) [&_[data-nowrap]]:whitespace-nowrap';

type LegalContentBody =
	| { children: React.ReactNode; html?: never }
	| { html: string; children?: never };

type LegalContentLayoutProps = LegalContentBody & {
	title: string;
	meta?: React.ReactNode;
};

export function LegalContentLayout({
	title,
	meta,
	children,
	html,
}: LegalContentLayoutProps) {
	return (
		<div className="min-h-screen bg-bg text-(--text-primary)">
			<main id={LEGAL_CONTENT_ID} className={`${PAGE_CONTAINER} py-section`}>
				<h1 className={`${DISPLAY} mb-12 text-(--text-primary)`}>{title}</h1>
				{meta && <div className={`${META} mb-12 space-y-2`}>{meta}</div>}
				{html === undefined ? (
					<div className={PROSE}>{children}</div>
				) : (
					<div className={PROSE} dangerouslySetInnerHTML={{ __html: html }} />
				)}
			</main>
		</div>
	);
}
