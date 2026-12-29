/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	OnboardingGoal,
	OnboardingStep,
	type UserOnboarding,
} from '@snapflow/api-client';
import { ORGANIZATION_ROLE } from '@snapflow/organization-access';
import { Path, resolvePath } from '#lib/routing/paths.ts';

export const SETUP_GOAL_PARAM = 'goal';

export const ONBOARDING_STEPS = [
	OnboardingStep.Goal,
	OnboardingStep.Runtime,
	OnboardingStep.FirstRun,
	OnboardingStep.Done,
] as const satisfies readonly OnboardingStep[];

const SETUP_ROLES: readonly string[] = [
	ORGANIZATION_ROLE.OWNER,
	ORGANIZATION_ROLE.ADMIN,
];

const ONBOARDING_GOALS: readonly string[] = Object.values(OnboardingGoal);

export interface OnboardingStepCopy {
	title: string;
	description: string;
	heading: string;
	lead: string;
}

const GOAL_COPY: OnboardingStepCopy = {
	title: 'Your goal',
	description: 'What you want to do first',
	heading: 'Welcome to Snapflow',
	lead: 'Snapflow runs your apps and sandboxes on a marketplace of independently run machines. Pay by the second in USDC.',
};

const RUNTIME_COPY = {
	[OnboardingGoal.Deploy]: {
		title: 'Add funds',
		description: 'Your balance in USDC',
		heading: 'Add funds to your balance',
		lead: 'Your services run on marketplace machines. Snapflow picks one for you, or you choose one for each service later.',
	},
	[OnboardingGoal.Sandboxes]: {
		title: 'Add funds',
		description: 'Your balance in USDC',
		heading: 'Add funds to your balance',
		lead: 'Your sandboxes run on marketplace machines. Snapflow picks one for you, or you choose one for each sandbox later.',
	},
	[OnboardingGoal.Host]: {
		title: 'Connect your machine',
		description: 'Install the agent and qualify',
		heading: 'Connect your machine',
		lead: 'Run one command on the machine. It connects, benchmarks itself and shows up here.',
	},
} as const satisfies Record<OnboardingGoal, OnboardingStepCopy>;

const FIRST_RUN_COPY = {
	[OnboardingGoal.Deploy]: {
		title: 'First deploy',
		description: 'Ship something real',
		heading: 'Ship something',
		lead: 'Deploy a template now, or start from your own code.',
	},
	[OnboardingGoal.Sandboxes]: {
		title: 'First sandbox',
		description: 'Create one from your code',
		heading: 'Create your first sandbox',
		lead: 'Make an API key, run the snippet, and the sandbox shows up here.',
	},
	[OnboardingGoal.Host]: {
		title: 'Get paid',
		description: 'Payout wallet and rates',
		heading: 'Get paid for your machine',
		lead: 'Choose where your earnings go and what you charge.',
	},
} as const satisfies Record<OnboardingGoal, OnboardingStepCopy>;

const DONE_COPY: OnboardingStepCopy = {
	title: 'Done',
	description: 'Your next steps',
	heading: "You're set up",
	lead: 'Here is what usually comes next. The checklist on Home keeps track of anything left.',
};

export function onboardingStepCopy(
	step: OnboardingStep,
	goal: OnboardingGoal | null
): OnboardingStepCopy {
	const chosen = goal ?? OnboardingGoal.Deploy;
	switch (step) {
		case OnboardingStep.Goal:
			return GOAL_COPY;
		case OnboardingStep.Runtime:
			return RUNTIME_COPY[chosen];
		case OnboardingStep.FirstRun:
			return FIRST_RUN_COPY[chosen];
		case OnboardingStep.Done:
			return DONE_COPY;
	}
}

export function onboardingPending(onboarding: UserOnboarding): boolean {
	return onboarding.completedAt === null;
}

export function runsSetup(roles: readonly string[]): boolean {
	return roles.some((role) => SETUP_ROLES.includes(role));
}

export function isOnboardingGoal(
	value: string | null
): value is OnboardingGoal {
	return value !== null && ONBOARDING_GOALS.includes(value);
}

export function setupHref(goal?: OnboardingGoal): string {
	const href = resolvePath(Path.SETUP);
	return goal
		? `${href}?${new URLSearchParams({ [SETUP_GOAL_PARAM]: goal })}`
		: href;
}
