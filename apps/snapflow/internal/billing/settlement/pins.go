// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package settlement

func nextOffer[T comparable](pinned T, stored *T, offered T) (*T, bool) {
	var next *T
	if pinned != offered {
		next = &offered
	}
	return next, !sameOffer(stored, next)
}

func sameOffer[T comparable](left, right *T) bool {
	if left == nil || right == nil {
		return left == right
	}
	return *left == *right
}
