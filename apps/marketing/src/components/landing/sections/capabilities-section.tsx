/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	AnimatedSection,
	SectionHeading,
} from '@/components/ui/marketing-primitives';
import {
	CARD,
	CARD_BODY,
	CARD_TITLE,
	CONTENT_WIDTH,
	MONO_LABEL,
	SECTION_INSET,
	SECTION_SPACE,
} from '@/lib/marketing-styles';

const capabilities = [
	[
		'01',
		'Run it once or keep it online.',
		'Start a job that stops when it is done, or keep an app, API, or game server running.',
	],
	[
		'02',
		'Choose what it needs.',
		'Set the CPU, memory, and storage, and add a GPU when needed. Then compare the machines that fit, nearest first.',
	],
	[
		'03',
		'Work inside it.',
		'Run commands, open a shell, follow logs, and move files through the SDK.',
	],
	[
		'04',
		'Put it online.',
		'Expose HTTP, TCP, or UDP ports. Use a Snapflow address or your own domain, with public or protected access.',
	],
	[
		'05',
		'Keep data between runs.',
		'Attach a volume, take snapshots, and schedule backups you can restore.',
	],
	[
		'06',
		'Update without starting over.',
		'Roll out a new container image, keep earlier versions, and return to one when needed.',
	],
] as const;

export function CapabilitiesSection() {
	return (
		<AnimatedSection id="capabilities" className={SECTION_SPACE}>
			<div className={`${CONTENT_WIDTH} ${SECTION_INSET}`}>
				<SectionHeading
					eyebrow="Workloads"
					title="From quick jobs to always-on apps."
					icon="capabilities"
					align="left"
				/>
				<div className="mt-10 grid gap-4 min-[769px]:mt-14 min-[769px]:grid-cols-2 min-[769px]:gap-6 lg:grid-cols-3">
					{capabilities.map(([number, title, copy]) => (
						<article key={number} className={`${CARD} p-6 min-[769px]:p-8`}>
							<span className={`${MONO_LABEL} block text-accent`}>
								[ {number} ]
							</span>
							<h3 className={`${CARD_TITLE} mt-3`}>{title}</h3>
							<p className={`mt-3 ${CARD_BODY}`}>{copy}</p>
						</article>
					))}
				</div>
			</div>
		</AnimatedSection>
	);
}
