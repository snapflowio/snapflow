/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { useEffect, useState } from 'react';
import { TERMINAL_COPY } from '@/data/landing-copy';
import { useInView } from '@/hooks/use-in-view';
import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion';
import { useTypingAnimation } from '@/hooks/use-typing-animation';
import { MONO_FONT } from '@/lib/marketing-styles';

const TIMING = {
	startMs: 600,
	typeMs: 42,
	commandStartMs: 520,
	outputMs: 340,
} as const;

type ScriptLine = {
	kind: 'command' | 'output' | 'result';
	text: string;
};

const SCRIPT: readonly ScriptLine[] = [
	{ kind: 'command', text: TERMINAL_COPY.install },
	{ kind: 'output', text: TERMINAL_COPY.installed },
	{ kind: 'output', text: TERMINAL_COPY.keyLoaded },
	{ kind: 'command', text: TERMINAL_COPY.run },
	{ kind: 'output', text: TERMINAL_COPY.planning },
	{ kind: 'result', text: TERMINAL_COPY.running },
];

const UNITS = SCRIPT.map((line) =>
	line.kind === 'command' ? line.text.length : 1
);
const TOTAL_UNITS = UNITS.reduce((sum, units) => sum + units, 0);
const DELAYS = SCRIPT.flatMap((line) => {
	if (line.kind !== 'command') return [TIMING.outputMs];
	return Array.from(line.text, (_character, index) =>
		index === 0 ? TIMING.commandStartMs : TIMING.typeMs
	);
});

const PROMPT = 'λ';
const PROMPT_CLASS = 'text-accent';
const CURSOR =
	'ml-1 inline-block h-3.5 w-2 shrink-0 animate-[snapflow-cursor_1s_step-end_infinite] bg-accent align-middle motion-reduce:animate-none';

function Cursor() {
	return <span className={CURSOR} />;
}

function LiveLine({ line, shown }: { line: ScriptLine; shown: number }) {
	if (line.kind === 'command') {
		return (
			<div className="whitespace-nowrap">
				<span className={PROMPT_CLASS}>{PROMPT}</span>{' '}
				<span>{line.text.slice(0, shown)}</span>
			</div>
		);
	}
	if (line.kind === 'output') {
		return <div className="text-(--text-subtle)">{line.text}</div>;
	}
	return (
		<div className="pt-3">
			<span className={PROMPT_CLASS}>✓</span> {line.text}{' '}
			<span className="text-(--text-disabled)">
				{TERMINAL_COPY.usageLabel}{' '}
				<span className={PROMPT_CLASS}>{TERMINAL_COPY.usageValue}</span> ·{' '}
				{TERMINAL_COPY.priceLabel}{' '}
				<span className={PROMPT_CLASS}>{TERMINAL_COPY.priceValue}</span>
			</span>
		</div>
	);
}

function CyclingPrompt({ active }: { active: boolean }) {
	const typed = useTypingAnimation(TERMINAL_COPY.phrases, active);
	return (
		<div className="flex items-center whitespace-nowrap pt-3">
			<span className={PROMPT_CLASS}>{PROMPT}</span>
			<span className="ml-[.6ch]">{typed}</span>
			<Cursor />
		</div>
	);
}

export function ConsoleTerminal() {
	const { ref, visible } = useInView<HTMLDivElement>();
	const reducedMotion = usePrefersReducedMotion();
	const [revealed, setRevealed] = useState(0);

	useEffect(() => {
		if (reducedMotion) {
			setRevealed(TOTAL_UNITS);
			return;
		}
		if (!visible) return;
		let value = 0;
		setRevealed(value);
		const tick = () => {
			value += 1;
			setRevealed(value);
			if (value < TOTAL_UNITS) {
				timer = window.setTimeout(tick, DELAYS[value] ?? TIMING.typeMs);
			}
		};
		let timer = window.setTimeout(tick, TIMING.startMs);
		return () => clearTimeout(timer);
	}, [visible, reducedMotion]);

	let budget = revealed;
	const lines = SCRIPT.map((line, index) => {
		const shown = Math.min(UNITS[index] ?? 0, budget);
		budget -= shown;
		return { line, shown, typing: shown > 0 && shown < (UNITS[index] ?? 0) };
	}).filter(({ shown }) => shown > 0);
	const done = revealed >= TOTAL_UNITS;
	const typingIndex = lines.findIndex(({ typing }) => typing);

	return (
		<div
			ref={ref}
			className={`${MONO_FONT} min-h-[20rem] p-5 text-[.75rem] leading-[1.9] md:p-8 md:text-[.875rem]`}
		>
			{lines.map(({ line, shown }, index) => (
				<div key={line.text} className="flex items-center">
					<LiveLine line={line} shown={shown} />
					{index === typingIndex && <Cursor />}
				</div>
			))}
			{!done && typingIndex < 0 && <Cursor />}
			{done && <CyclingPrompt active={visible} />}
		</div>
	);
}
