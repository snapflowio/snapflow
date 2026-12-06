// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package workload

import "strings"

const (
	MaximumReasonLength     = 2048
	MaximumDiagnosticLength = 512
)

func BoundedReason(reason string, limit int) string {
	runes := []rune(strings.TrimSpace(reason))
	if len(runes) <= limit {
		return string(runes)
	}
	return string(runes[:limit])
}
