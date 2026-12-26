/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DOMAIN_DEFAULTS } from '@snapflow/schemas/domain/constants/domain.constants';
import { DomainCertificateType } from '@snapflow/schemas/domain/enums/domain-certificate-type.enum';
import type { Domain } from '../entities/domain.entity';

export function domainUrl({
	host,
	path,
	https,
	certificateType,
}: Pick<Domain, 'host' | 'path' | 'https' | 'certificateType'>): string {
	const secure =
		https || certificateType === DomainCertificateType.CUSTOM_HOSTNAME;
	return `${secure ? 'https' : 'http'}://${host}${path === DOMAIN_DEFAULTS.PATH ? '' : path}`;
}
