/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { HostProfile } from '../../../marketplace/entities/host-profile.entity';
import { SanctionsCaseSide } from '../../enums/sanctions/sanctions-case-side.enum';
import { SanctionsSubjectKind } from '../../enums/sanctions/sanctions-subject-kind.enum';
import type { SubjectObservation } from '../../services/sanctions/sanctions-subject.service';

export function hostProfileObservation(
	profile: Pick<HostProfile, 'organizationId' | 'displayName' | 'updatedAt'>
): SubjectObservation {
	return {
		kind: SanctionsSubjectKind.HOST_PROFILE,
		reference: profile.organizationId,
		organizationId: profile.organizationId,
		side: SanctionsCaseSide.HOST,
		names: profile.displayName ? [profile.displayName] : [],
		dataVersionAt: profile.updatedAt,
	};
}
