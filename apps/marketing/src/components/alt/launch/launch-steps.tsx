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
import { BODY, ITEM_TITLE } from '@/lib/marketing-styles';
import { SCENE_TILE } from '../alt-styles';

const STEPS = OWNERS_COPY.steps;
const SEGMENT =
	'flex h-full cursor-pointer items-center justify-center rounded-full px-5 font-medium text-sm transition-colors duration-(--motion-quick) motion-reduce:transition-none';
const SEGMENT_ACTIVE = 'bg-surface-5 text-(--text-primary)';
const SEGMENT_IDLE = 'text-(--text-muted) hover-hover:text-(--text-secondary)';

export function LaunchSteps() {
	const [active, setActive] = useState(0);
	const step = STEPS[active] ?? STEPS[0];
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
				className={`${SCENE_TILE} mt-8 aspect-square w-full max-w-4xl rounded-3xl sm:aspect-16/10`}
			>
				<NightShift step={step.scene} />
			</div>
			<div aria-live="polite" className="mt-8 max-w-measure text-center">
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
