/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QuietDither } from '@/components/landing/visuals/quiet-dither/quiet-dither';
import { TERMINAL_COPY } from '@/data/landing-copy';
import { useInView } from '@/hooks/use-in-view';
import { useTypingAnimation } from '@/hooks/use-typing-animation';
import { MONO_FONT, SCENE_FRAME } from '@/lib/marketing-styles';

const TERMINAL_LINE =
	'animate-[snapflow-terminal-line_.01s_linear_both] motion-reduce:animate-none';

const chassisSlots = [
	'slot-a',
	'slot-b',
	'slot-c',
	'slot-d',
	'slot-e',
] as const;
const windowControls = [
	'control-close',
	'control-minimize',
	'control-maximize',
] as const;

const snapflowAscii = `███████╗███╗   ██╗ █████╗ ██████╗ ███████╗██╗      ██████╗ ██╗    ██╗
██╔════╝████╗  ██║██╔══██╗██╔══██╗██╔════╝██║     ██╔═══██╗██║    ██║
███████╗██╔██╗ ██║███████║██████╔╝█████╗  ██║     ██║   ██║██║ █╗ ██║
╚════██║██║╚██╗██║██╔══██║██╔═══╝ ██╔══╝  ██║     ██║   ██║██║███╗██║
███████║██║ ╚████║██║  ██║██║     ██║     ███████╗╚██████╔╝╚███╔███╔╝
╚══════╝╚═╝  ╚═══╝╚═╝  ╚═╝╚═╝     ╚═╝     ╚══════╝ ╚═════╝  ╚══╝╚══╝`;

function TypingPrompt() {
	const { ref, visible } = useInView<HTMLDivElement>();
	const typed = useTypingAnimation(TERMINAL_COPY.phrases, visible);

	return (
		<div
			ref={ref}
			className={`${TERMINAL_LINE} flex min-h-[1.8em] min-w-0 items-center overflow-hidden pt-3 whitespace-nowrap text-[.7rem] [animation-delay:4.8s] md:text-[.85rem]`}
		>
			<span className="shrink-0 text-accent">λ</span>
			<span className="ml-[.6ch]">{typed}</span>
			<span className="ml-1 inline-block h-3.75 w-2 shrink-0 animate-[snapflow-cursor_1s_step-end_infinite] bg-accent align-middle" />
		</div>
	);
}

export function TerminalMock() {
	return (
		<div className={`${SCENE_FRAME} px-5 py-16 md:px-12 md:py-24`}>
			<QuietDither />
			<div className="relative z-1 mx-auto w-full max-w-170">
				<div className="relative rounded-2xl border border-border bg-[linear-gradient(160deg,var(--surface-3),var(--surface-1),var(--bg))] p-5 shadow-(--device-shadow)">
					<div className="mb-3 flex gap-1">
						{chassisSlots.map((slot) => (
							<span
								key={slot}
								className="h-0.75 flex-1 rounded-xs bg-(--text-primary)/4"
							/>
						))}
					</div>
					<div className="flex aspect-16/12 flex-col overflow-hidden rounded-lg border-2 border-border shadow-(--device-screen-shadow) max-md:aspect-auto">
						<div className="relative flex flex-1 flex-col overflow-hidden bg-terminal-screen">
							<div className="relative flex items-center border-border border-b bg-(--text-primary)/2 px-5 py-3">
								<span className="flex gap-1.5">
									{windowControls.map((control) => (
										<i
											key={control}
											className="size-2 rounded-full bg-(--text-primary)/15"
										/>
									))}
								</span>
								<span
									className={`${MONO_FONT} absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-[.55rem] uppercase tracking-widest text-(--text-disabled) min-[481px]:text-[.65rem] md:text-[.75rem]`}
								>
									{TERMINAL_COPY.title}
								</span>
								<i className="ml-auto size-1.5 bg-accent/50" />
							</div>
							<div
								className={`${MONO_FONT} flex-1 p-4 text-[.75rem] leading-[1.8] md:p-7 md:text-[.85rem]`}
							>
								<div className={`${TERMINAL_LINE} [animation-delay:.4s]`}>
									<span className="text-accent">λ</span>{' '}
									<span>{TERMINAL_COPY.install}</span>
								</div>
								<div className={`${TERMINAL_LINE} pt-2 [animation-delay:1s]`}>
									<pre
										className={`${MONO_FONT} m-0 text-[clamp(.29rem,1.22vw,.5rem)] leading-tight tracking-[-.04em] text-(--text-disabled)`}
									>
										{snapflowAscii}
									</pre>
								</div>
								<div
									className={`${TERMINAL_LINE} pt-2 text-(--text-subtle) [animation-delay:1.8s]`}
								>
									{TERMINAL_COPY.installed}
								</div>
								<div
									className={`${TERMINAL_LINE} text-(--text-subtle) [animation-delay:2.4s]`}
								>
									{TERMINAL_COPY.keyLoaded}
								</div>
								<div
									className={`${TERMINAL_LINE} text-(--text-subtle) [animation-delay:3.2s]`}
								>
									<span className="text-accent">λ</span>{' '}
									<span>{TERMINAL_COPY.run}</span>
								</div>
								<div
									className={`${TERMINAL_LINE} text-(--text-subtle) [animation-delay:3.6s]`}
								>
									{TERMINAL_COPY.planning}
								</div>
								<div className={`${TERMINAL_LINE} pt-3 [animation-delay:4.2s]`}>
									<span className="text-accent">✓</span> {TERMINAL_COPY.running}{' '}
									<span className="text-[.75rem] text-(--text-disabled)">
										{TERMINAL_COPY.usageLabel}{' '}
										<span className="text-accent">
											{TERMINAL_COPY.usageValue}
										</span>{' '}
										· {TERMINAL_COPY.priceLabel}{' '}
										<span className="text-accent">
											{TERMINAL_COPY.priceValue}
										</span>
									</span>
								</div>
								<TypingPrompt />
							</div>
						</div>
					</div>
					<div
						className={`${MONO_FONT} mt-5 grid grid-cols-[1fr_auto_1fr_1fr] items-center border-border border-t pt-4 pb-2 text-[.6rem] uppercase tracking-[.2em] text-(--text-disabled)`}
					>
						<span>{TERMINAL_COPY.footerLeft}</span>
						<i className="mx-3 size-1 rounded-full bg-accent/50" />
						<span className="text-center text-accent/50">
							{TERMINAL_COPY.footerCenter}
						</span>
						<span className="text-right">{TERMINAL_COPY.footerRight}</span>
					</div>
				</div>
			</div>
		</div>
	);
}
