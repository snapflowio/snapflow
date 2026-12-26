/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SITE_CONFIG } from '@/config/site';
import { EmailLink } from './legal-contact-block';
import { LegalContentLayout } from './legal-content-layout';

export interface AccessibilityReview {
	dateTime: string;
	label: string;
}

interface AccessibilityPageProps {
	reviewed: AccessibilityReview;
}

const WCAG_URL = 'https://www.w3.org/TR/WCAG22/';

export function AccessibilityPage({ reviewed }: AccessibilityPageProps) {
	return (
		<LegalContentLayout
			title="Accessibility"
			meta={
				<p>
					Last reviewed{' '}
					<time dateTime={reviewed.dateTime}>{reviewed.label}</time>
				</p>
			}
		>
			<p>
				We want everyone to be able to use {SITE_CONFIG.NAME}, including people
				who use a screen reader, a keyboard, voice control, magnification or
				high contrast.
			</p>
			<h2>Our standard</h2>
			<p>
				We build this website, the sign-in pages, the dashboard and the
				documentation to meet the{' '}
				<a href={WCAG_URL}>Web Content Accessibility Guidelines (WCAG) 2.2</a>{' '}
				at level AA. We check pages with automated tools and by hand, with a
				keyboard and at small screen widths, and we fix what we find.
			</p>
			<h2>Known limits</h2>
			<ul>
				<li>
					The remote desktop shows a live picture of another computer, which
					screen readers cannot read. The terminal, SSH, the API and the command
					line do the same work in text.
				</li>
				<li>
					The terminal has a screen reader mode, but programs that redraw the
					whole screen can still be hard to follow. SSH from your own terminal
					works with your own settings.
				</li>
				<li>
					Apps and sites that customers run on {SITE_CONFIG.NAME} belong to
					those customers, and we do not control how accessible they are.
				</li>
				<li>
					The human verification check on some forms comes from another company.
					If it blocks you, write to us and we will help you another way.
				</li>
			</ul>
			<h2>Tell us about a problem</h2>
			<p>
				If something is hard to use, or you need information in another format,
				write to <EmailLink email={SITE_CONFIG.SUPPORT_EMAIL} />. Tell us the
				page, what you tried to do, and the browser and assistive technology you
				use. We aim to answer within five business days.
			</p>
		</LegalContentLayout>
	);
}
