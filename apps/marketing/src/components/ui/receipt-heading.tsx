/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type ReactNode, useEffect, useRef } from 'react';

export function ReceiptHeading({ children }: { children: ReactNode }) {
	const headingRef = useRef<HTMLHeadingElement>(null);

	useEffect(() => {
		headingRef.current?.focus();
	}, []);

	return (
		<h2 ref={headingRef} tabIndex={-1} className="mt-0!">
			{children}
		</h2>
	);
}
