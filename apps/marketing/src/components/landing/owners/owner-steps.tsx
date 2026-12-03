/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { useState } from 'react';
import { NightShift } from '@/components/landing/visuals/night-shift/night-shift';
import { OWNERS_COPY } from '@/data/landing-copy';
import { BODY, ITEM_TITLE, SCENE_FRAME } from '@/lib/marketing-styles';
import { OwnerStepPanel } from './owner-step-panel';

const STEPS = OWNERS_COPY.steps;
const [FIRST_STEP] = STEPS;
const SEGMENT =
	'flex h-full min-w-0 cursor-pointer items-center justify-center rounded-full px-4 font-medium text-sm transition-colors duration-(--motion-quick) motion-reduce:transition-none sm:px-6';
const SEGMENT_ACTIVE = 'bg-surface-5 text-(--text-primary)';
const SEGMENT_IDLE = 'text-(--text-muted) hover-hover:text-(--text-secondary)';

export function OwnerSteps() {
	const [active, setActive] = useState(0);
	const step = STEPS[active] ?? FIRST_STEP;
	return (
		<div className="flex w-full flex-col items-center">
			<fieldset className="m-0 min-w-0 border-0 p-0">
				<legend className="sr-only">{OWNERS_COPY.statement}</legend>
				<div className="grid h-11 auto-cols-fr grid-flow-col gap-1 rounded-full border border-border bg-surface-1 p-1">
					{STEPS.map((item, index) => (
						<button
							key={item.title}
							type="button"
							aria-pressed={index === active}
							onClick={() => setActive(index)}
							className={`${SEGMENT} ${index === active ? SEGMENT_ACTIVE : SEGMENT_IDLE}`}
						>
							{item.title}
						</button>
					))}
				</div>
			</fieldset>
			<div
				className={`${SCENE_FRAME} mt-8 flex w-full max-w-5xl flex-col justify-end p-3 pt-72 sm:aspect-16/10 sm:p-6`}
			>
				<div className="absolute inset-x-0 top-0 h-80 sm:inset-0 sm:h-auto">
					<NightShift step={step.scene} />
				</div>
				<OwnerStepPanel
					step={step.scene}
					className="relative w-full sm:max-w-xs"
				/>
			</div>
			<div aria-live="polite" className="mt-10 max-w-measure text-center">
				<h3 className={`${ITEM_TITLE} m-0`}>{step.heading}</h3>
				{step.paragraphs.map((paragraph) => (
					<p key={paragraph} className={`${BODY} m-0 mt-2`}>
						{paragraph}
					</p>
				))}
			</div>
		</div>
	);
}
