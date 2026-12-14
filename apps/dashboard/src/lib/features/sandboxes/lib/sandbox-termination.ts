/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type Sandbox,
	SandboxDesiredState,
	type SandboxListItem,
	SandboxState,
	type SandboxTermination,
} from '@snapflow/api-client';
import {
	SandboxTerminationReason,
	UNEXPECTED_TERMINATION_REASONS,
} from '@snapflow/schemas/sandbox/enums/sandbox-termination-reason.enum';

type TerminationReasonView = Pick<
	SandboxListItem,
	'errorReason' | 'termination'
>;

type TerminationContext = Pick<Sandbox, 'memory' | 'workload'>;

type UnexpectedStopView = TerminationContext &
	Pick<
		Sandbox,
		'state' | 'desiredState' | 'errorReason' | 'termination' | 'preemptedAt'
	>;

interface TerminationCopy {
	title: string;
	guidance: (context: TerminationContext) => string;
}

export interface TerminationSummary {
	title: string;
	guidance: string;
	crashLoop: boolean;
}

export interface UnexpectedStop {
	title: string;
	reason: string;
	guidance: string;
}

const UNNAMED_STOP_SIGNAL = 'its stop signal';

const UNEXPECTED_REASONS: ReadonlySet<string> = new Set(
	UNEXPECTED_TERMINATION_REASONS
);

const TERMINATION_COPY = {
	[SandboxTerminationReason.COMPLETED]: {
		title: 'Workload completed',
		guidance: () =>
			'It exited on its own with code 0. Start the sandbox to run it again.',
	},
	[SandboxTerminationReason.FAILED]: {
		title: 'Workload failed',
		guidance: () =>
			'It exited with an error. Check its logs for the cause, then start the sandbox again.',
	},
	[SandboxTerminationReason.GRACEFUL_STOPPED]: {
		title: 'Stopped gracefully',
		guidance: () =>
			'The workload exited after its stop signal, within the grace period.',
	},
	[SandboxTerminationReason.KILLED_AFTER_GRACE]: {
		title: 'Killed after the grace period',
		guidance: ({ workload }) =>
			`The workload did not exit within the grace period after ${workload?.stopSignal ?? UNNAMED_STOP_SIGNAL}, so it was killed. Raise the grace period, or check that it exits on that signal.`,
	},
	[SandboxTerminationReason.OOM_KILLED]: {
		title: 'Out of memory',
		guidance: ({ memory }) =>
			`The workload used all of its ${memory} GiB of memory and was killed. Resize the sandbox to more memory, or lower its memory use.`,
	},
	[SandboxTerminationReason.FORCE_STOPPED]: {
		title: 'Force stopped',
		guidance: () =>
			'It was stopped at once, without its stop signal or grace period.',
	},
	[SandboxTerminationReason.CRASHED]: {
		title: 'Crashed',
		guidance: () =>
			'The sandbox stopped without a workload exit, for example after a guest or machine failure. Its disk is intact; start it to boot again from its disk.',
	},
} as const satisfies Record<SandboxTerminationReason, TerminationCopy>;

const CRASH_LOOP_TITLE = 'Crash loop';
const RESTARTING_TITLE = 'Restarting after an unexpected stop';
const RESTARTING_GUIDANCE =
	'Snapflow starts it again from its disk with increasing delays. Stop it to cancel the restart.';
const PREEMPTED = {
	title: 'Preempted for an on-demand sandbox',
	reason: 'Its machine needed the capacity for an on-demand sandbox.',
	guidance:
		'Interruptible sandboxes are stopped and archived when their capacity is needed. Start it to run again on any machine with idle capacity.',
} as const;

function crashLoopGuidance(termination: SandboxTermination): string {
	return `The workload failed ${termination.restarts} times in a row, so Snapflow stopped restarting it. Fix the cause, then start the sandbox again.`;
}

export function terminationSummary(
	termination: SandboxTermination,
	context: TerminationContext
): TerminationSummary {
	const copy = TERMINATION_COPY[termination.reason];
	const crashLoop = termination.restartLimitReached;
	return {
		title: crashLoop ? `${CRASH_LOOP_TITLE}: ${copy.title}` : copy.title,
		guidance: crashLoop
			? `${crashLoopGuidance(termination)} ${copy.guidance(context)}`
			: copy.guidance(context),
		crashLoop,
	};
}

export function terminationTitle(termination: SandboxTermination): string {
	return TERMINATION_COPY[termination.reason].title;
}

function isUnexpected(termination: SandboxTermination): boolean {
	return (
		termination.restartLimitReached ||
		UNEXPECTED_REASONS.has(termination.reason)
	);
}

export function sandboxStateReason(
	sandbox: TerminationReasonView
): string | undefined {
	if (sandbox.errorReason) return sandbox.errorReason;
	const { termination } = sandbox;
	return termination && isUnexpected(termination)
		? terminationTitle(termination)
		: undefined;
}

export function sandboxUnexpectedStop(
	sandbox: UnexpectedStopView
): UnexpectedStop | null {
	if (sandbox.preemptedAt && !sandbox.errorReason) return PREEMPTED;
	const { termination } = sandbox;
	if (!termination || sandbox.errorReason || !isUnexpected(termination)) {
		return null;
	}
	const summary = terminationSummary(termination, sandbox);
	const restarting =
		!summary.crashLoop &&
		sandbox.desiredState === SandboxDesiredState.Started &&
		sandbox.state !== SandboxState.Started;
	return {
		title: restarting ? RESTARTING_TITLE : summary.title,
		reason: termination.message,
		guidance: restarting ? RESTARTING_GUIDANCE : summary.guidance,
	};
}
