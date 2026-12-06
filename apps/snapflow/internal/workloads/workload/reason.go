// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package workload

import (
	"strings"
	"unicode/utf16"
)

const MaximumReasonLength = 2048

func BoundedReason(reason string, limit int) string {
	trimmed := strings.TrimSpace(reason)
	units := 0
	for index, character := range trimmed {
		units += utf16.RuneLen(character)
		if units > limit {
			return trimmed[:index]
		}
	}
	return trimmed
}
