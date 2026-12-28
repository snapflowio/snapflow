// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package fs

const (
	maxMatchBytes      = 16 << 20
	matchOverheadBytes = 64
)

type matchBudget struct {
	bytes     int
	truncated bool
}

func (b *matchBudget) take(size int) bool {
	b.bytes += matchOverheadBytes + size
	if b.bytes > maxMatchBytes {
		b.truncated = true
		return false
	}
	return true
}
