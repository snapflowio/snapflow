/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { NightShift } from '@/components/landing/visuals/night-shift/night-shift';
import {
	BODY,
	INDEX_NUMBER,
	ITEM_TITLE,
	indexNumber,
	VISUAL_GAP,
} from '@/lib/marketing-styles';

const STEP_DURATION_MS = 6000;
const STEP_PROGRESS =
	'animate-[snapflow-progress_6s_linear_forwards] motion-reduce:h-full motion-reduce:animate-none';

const approaches = [
	{
		title: 'Connect',
		scene: 'connect',
		heading: 'Connect your machine.',
		paragraphs: [
			'Install Snapflow and link the machine to your account with a one-time code.',
			'Snapflow benchmarks the machine before it is listed for work.',
		],
	},
	{
		title: 'Limits',
		scene: 'limits',
		heading: 'Set its limits.',
		paragraphs: [
			'Choose how much CPU, memory, storage, and supported GPU capacity Snapflow can use.',
			'On supported machines, sandboxes run in microVMs separate from the machine and one another.',
		],
	},
	{
		title: 'Control',
		scene: 'control',
		heading: 'Choose when it works.',
		paragraphs: [
			'Make the machine available when it suits you, and pause new work when you need the machine back.',
			'See its status, current work, and resource use from the dashboard.',
		],
	},
] as const;

export function ApproachStepper({ children }: { children: ReactNode }) {
	const [active, setActive] = useState(0);
	const [paused, setPaused] = useState(false);
	const containerRef = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const container = containerRef.current;
		if (!container) return;
		const pause = () => setPaused(true);
		const resume = () => setPaused(false);
		container.addEventListener('mouseenter', pause);
		container.addEventListener('mouseleave', resume);
		return () => {
			container.removeEventListener('mouseenter', pause);
			container.removeEventListener('mouseleave', resume);
		};
	}, []);
	useEffect(() => {
		if (paused) return;
		const timer = window.setInterval(
			() => setActive((value) => (value + 1) % approaches.length),
			STEP_DURATION_MS
		);
		return () => clearInterval(timer);
	}, [paused]);
	return (
		<div
			data-night-shift-scene
			className="grid gap-16 lg:grid-cols-12 lg:gap-12"
			ref={containerRef}
		>
			<div className="lg:sticky lg:top-24 lg:col-span-5 lg:self-start">
				<div data-rise>{children}</div>
				<ol className={`${VISUAL_GAP} m-0 grid list-none gap-2 p-0`}>
					{approaches.map((item, index) => {
						const current = active === index;
						return (
							<li key={item.title}>
								<button
									type="button"
									onClick={() => setActive(index)}
									aria-pressed={current}
									className="relative flex w-full cursor-pointer gap-6 rounded-sm py-4 pl-6 text-left"
								>
									<span className="absolute inset-y-0 left-0 w-0.5 bg-border">
										<span
											key={`${item.title}-${current ? 'active' : 'idle'}`}
											className={`block w-full bg-(--text-muted) ${current ? STEP_PROGRESS : 'h-0'}`}
											style={{
												animationPlayState: paused ? 'paused' : 'running',
											}}
										/>
									</span>
									<span className={`${INDEX_NUMBER} pt-0.5`}>
										{indexNumber(index)}
									</span>
									<span className="min-w-0 flex-1">
										<span
											className={`${ITEM_TITLE} block transition-colors duration-(--motion-emphasis) ${current ? '' : 'text-(--text-muted)'}`}
										>
											{item.heading}
										</span>
										<span
											className={`grid transition-[grid-template-rows,opacity] duration-(--motion-emphasis) motion-reduce:transition-none ${current ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
										>
											<span className="overflow-hidden">
												{item.paragraphs.map((paragraph) => (
													<span
														key={paragraph}
														className={`${BODY} mt-2 block`}
													>
														{paragraph}
													</span>
												))}
											</span>
										</span>
									</span>
								</button>
							</li>
						);
					})}
				</ol>
			</div>
			<div
				data-rise
				data-night-shift-frame
				className="relative aspect-square overflow-hidden lg:col-span-7 lg:aspect-4/5"
			>
				<NightShift step={approaches[active]?.scene ?? approaches[0].scene} />
			</div>
		</div>
	);
}
