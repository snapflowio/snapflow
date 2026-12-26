/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { getPublicConfig } from '@snapflow/api-client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ABUSE_FORM_MESSAGE, API_BASE_PATH } from '@/constants/abuse';
import { loadTurnstile } from '@/lib/turnstile';

const FLEXIBLE_WIDGET_MINIMUM_WIDTH = 300;

interface TurnstileOptions {
	action: string;
	enabled: boolean;
	unreachableMessage: string;
}

export function useTurnstile({
	action,
	enabled,
	unreachableMessage,
}: TurnstileOptions) {
	const containerRef = useRef<HTMLDivElement>(null);
	const widgetRef = useRef<string | null>(null);
	const [siteKey, setSiteKey] = useState<string | null>(null);
	const [attempt, setAttempt] = useState(0);
	const [token, setToken] = useState<string | null>(null);
	const [failure, setFailure] = useState<string | null>(null);

	useEffect(() => {
		if (siteKey) return;
		let detached = false;
		getPublicConfig({ baseUrl: API_BASE_PATH }).then(
			({ data }) => {
				if (detached) return;
				setFailure(null);
				setSiteKey(data.humanVerification.siteKey);
			},
			() => {
				if (!detached) setFailure(unreachableMessage);
			}
		);
		return () => {
			detached = true;
		};
	}, [siteKey, attempt, unreachableMessage]);

	useEffect(() => {
		const container = containerRef.current;
		if (!enabled || !siteKey || !container) return;
		let detached = false;
		loadTurnstile().then(
			() => {
				if (detached) return;
				widgetRef.current =
					turnstile.render(container, {
						sitekey: siteKey,
						action,
						size:
							container.clientWidth < FLEXIBLE_WIDGET_MINIMUM_WIDTH
								? 'compact'
								: 'flexible',
						callback: (issued) => {
							setFailure(null);
							setToken(issued);
						},
						'expired-callback': () => setToken(null),
						'error-callback': () => {
							setToken(null);
							setFailure(ABUSE_FORM_MESSAGE.VERIFICATION_FAILED);
						},
					}) ?? null;
			},
			() => {
				if (!detached) setFailure(ABUSE_FORM_MESSAGE.VERIFICATION_UNAVAILABLE);
			}
		);
		return () => {
			detached = true;
			if (widgetRef.current) turnstile.remove(widgetRef.current);
			widgetRef.current = null;
			setToken(null);
		};
	}, [enabled, siteKey, action, attempt]);

	const reset = useCallback(() => {
		setToken(null);
		if (widgetRef.current) turnstile.reset(widgetRef.current);
	}, []);

	const retry = useCallback(() => {
		setFailure(null);
		setAttempt((previous) => previous + 1);
	}, []);

	return { containerRef, token, failure, reset, retry };
}
