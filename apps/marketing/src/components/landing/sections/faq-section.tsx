/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { useState } from 'react';
import {
	AnimatedSection,
	SectionHeading,
} from '@/components/ui/marketing-primitives';
import { FAQS } from '@/data/faqs';
import {
	CONTENT_WIDTH,
	DISPLAY_FONT,
	MONO_LABEL,
	SECTION_INSET,
	SECTION_SPACE,
} from '@/lib/marketing-styles';

export function FaqSection() {
	const [openItems, setOpenItems] = useState<Set<number>>(() => new Set());
	const toggle = (index: number) => {
		setOpenItems((current) => {
			const next = new Set(current);
			if (next.has(index)) next.delete(index);
			else next.add(index);
			return next;
		});
	};

	return (
		<AnimatedSection id="faq" className={SECTION_SPACE}>
			<div className={`${CONTENT_WIDTH} ${SECTION_INSET}`}>
				<SectionHeading
					eyebrow="FAQ"
					title="Frequently asked questions."
					icon="faq"
				/>
				<div className="mx-auto mt-10 max-w-200 border-border border-b min-[769px]:mt-14">
					{FAQS.map(([question, answer], index) => (
						<div key={question} className="group border-border border-t">
							<button
								type="button"
								className="flex w-full cursor-pointer items-center gap-4 px-6 py-5 text-left transition-colors duration-(--motion-quick) hover-hover:bg-surface-hover focus-visible:focus-ring-inset md:gap-5 md:py-6"
								aria-expanded={openItems.has(index)}
								onClick={() => toggle(index)}
							>
								<span className={`${MONO_LABEL} text-accent`}>
									{String(index + 1).padStart(2, '0')}
								</span>
								<span
									className={`${DISPLAY_FONT} heading-xxs flex-1 leading-tight tracking-[-.02em]`}
								>
									{question}
								</span>
								<span
									className={`shrink-0 text-(--text-subtle) transition-[transform,color] duration-(--motion-standard) ease-out group-hover:text-(--text-muted) ${openItems.has(index) ? 'transform-[rotate(180deg)] text-accent' : ''}`}
									aria-hidden="true"
								>
									<svg
										className="size-5"
										aria-hidden="true"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										strokeWidth="2"
										strokeLinecap="round"
										strokeLinejoin="round"
									>
										<polyline points="6 9 12 15 18 9" />
									</svg>
								</span>
							</button>
							<div
								className={`grid transition-[grid-template-rows] duration-(--motion-standard) ease-out ${openItems.has(index) ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
							>
								<div className="min-h-0 overflow-hidden">
									<p className="max-w-150 pr-6 pb-6 pl-15 text-sm leading-relaxed text-(--text-muted) md:pl-16">
										{answer}
									</p>
								</div>
							</div>
						</div>
					))}
				</div>
			</div>
		</AnimatedSection>
	);
}
