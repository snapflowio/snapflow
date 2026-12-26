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
import { createMutation } from '@tanstack/svelte-query';
import {
	completeOnboardingMutationOptions,
	recordOnboardingProgressMutationOptions,
} from '#lib/api/account/onboarding.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { goto } from '$app/navigation';
import { ONBOARDING_STEPS } from '../lib/onboarding.ts';

export class OnboardingWizard {
	readonly #progress = createMutation(() =>
		recordOnboardingProgressMutationOptions()
	);
	readonly #complete = createMutation(() =>
		completeOnboardingMutationOptions()
	);
	goal = $state<OnboardingGoal | null>(null);
	step = $state<OnboardingStep>(OnboardingStep.Goal);
	readonly index = $derived(ONBOARDING_STEPS.indexOf(this.step));
	readonly hosting = $derived(this.goal === OnboardingGoal.Host);
	readonly finishing = $derived(this.#complete.isPending);

	constructor(saved: UserOnboarding, requested: OnboardingGoal | null) {
		this.goal = saved.goal ?? requested;
		this.step = saved.step ?? OnboardingStep.Goal;
	}

	choose = (goal: OnboardingGoal): void => {
		this.goal = goal;
	};

	next = (): void => {
		this.#move(1);
	};

	back = (): void => {
		this.#move(-1);
	};

	finish = (href: string = resolvePath(Path.HOME)): void => {
		this.#complete.mutate(undefined, {
			onSuccess: () => goto(href),
		});
	};

	skip = async (): Promise<void> => {
		await this.#complete.mutateAsync(undefined);
		await goto(resolvePath(Path.HOME));
	};

	#move(offset: number): void {
		const step = ONBOARDING_STEPS[this.index + offset];
		if (!step) return;
		this.step = step;
		this.#progress.mutate({ goal: this.goal, step });
	}
}
