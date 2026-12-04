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
	DISPLAY_FONT,
	MONO_LABEL,
	PANEL,
	PANEL_CELL,
	SCENE_CELL,
} from '@/lib/marketing-styles';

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
	const [hovered, setHovered] = useState(false);
	const [focused, setFocused] = useState(false);
	const containerRef = useRef<HTMLDivElement>(null);
	const paused = hovered || focused;
	useEffect(() => {
		const container = containerRef.current;
		if (!container) return;
		const enter = () => setHovered(true);
		const leave = () => setHovered(false);
		const focusIn = () => setFocused(true);
		const focusOut = (event: FocusEvent) => {
			const next = event.relatedTarget;
			if (!(next instanceof Node && container.contains(next))) {
				setFocused(false);
			}
		};
		container.addEventListener('mouseenter', enter);
		container.addEventListener('mouseleave', leave);
		container.addEventListener('focusin', focusIn);
		container.addEventListener('focusout', focusOut);
		return () => {
			container.removeEventListener('mouseenter', enter);
			container.removeEventListener('mouseleave', leave);
			container.removeEventListener('focusin', focusIn);
			container.removeEventListener('focusout', focusOut);
		};
	}, []);
	return (
		<div
			data-night-shift-scene
			className={`${PANEL} grid lg:grid-cols-12`}
			ref={containerRef}
		>
			<div className="max-lg:contents lg:col-span-5 lg:flex lg:flex-col lg:border-border lg:border-r">
				<div className={PANEL_CELL}>{children}</div>
				<div className="grid border-border border-t max-lg:order-2 lg:mt-auto">
					{approaches.map((item, index) => (
						<button
							key={item.title}
							type="button"
							onClick={() => setActive(index)}
							className="relative flex w-full cursor-pointer flex-col justify-start overflow-visible border-border border-b px-5 py-5 text-left transition-colors duration-(--motion-quick) last:border-b-0 hover-hover:bg-surface-hover focus-visible:focus-ring-inset min-[769px]:px-8 min-[769px]:py-6 lg:px-12"
						>
							<span className="absolute inset-y-0 left-px w-0.5">
								<span
									key={`${item.title}-${active === index ? 'active' : 'idle'}`}
									className={`block w-full bg-accent ${active === index ? 'animate-[snapflow-progress_6s_linear_forwards] motion-reduce:h-full motion-reduce:animate-none' : 'h-0'}`}
									style={{ animationPlayState: paused ? 'paused' : 'running' }}
									onAnimationEnd={() =>
										setActive((index + 1) % approaches.length)
									}
								/>
							</span>
							<div className="flex flex-col gap-2">
								<span
									className={`${MONO_LABEL} ${active === index ? 'text-accent' : 'text-(--text-muted)'}`}
								>
									Step 0{index + 1}
								</span>
								<h3
									className={`${DISPLAY_FONT} text-xl leading-tight md:text-2xl transition-colors duration-(--motion-emphasis) ${active === index ? 'text-(--text-primary)' : 'text-(--text-muted)'}`}
								>
									{item.heading}
								</h3>
							</div>
							<div
								className={`grid transition-[grid-template-rows,opacity] duration-(--motion-emphasis) min-[769px]:grid-rows-[1fr] ${active === index ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 min-[769px]:opacity-75'}`}
							>
								<div className="overflow-hidden">
									{item.paragraphs.map((paragraph, paragraphIndex) => (
										<p
											key={paragraph}
											className={`${paragraphIndex === 0 ? 'mt-4' : 'mt-2'} text-sm leading-relaxed text-(--text-muted) min-[769px]:text-base`}
										>
											{paragraph}
										</p>
									))}
								</div>
							</div>
						</button>
					))}
				</div>
			</div>
			<div
				data-night-shift-frame
				className={`${SCENE_CELL} aspect-square border-t max-lg:order-1 lg:col-span-7 lg:aspect-auto lg:min-h-160 lg:border-t-0`}
			>
				<NightShift step={approaches[active]?.scene ?? approaches[0].scene} />
			</div>
		</div>
	);
}
