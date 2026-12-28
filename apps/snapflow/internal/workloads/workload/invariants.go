// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package workload

import (
	"fmt"
	"maps"
	"slices"
	"strings"
)

func requireUnique[Item any, Key comparable](field string, items []Item, key func(*Item) Key) error {
	seen := make(map[Key]bool, len(items))
	for index := range items {
		value := key(&items[index])
		if seen[value] {
			return fmt.Errorf("%s must not list %v twice", field, value)
		}
		seen[value] = true
	}
	return nil
}

func requireExactlyOne(field string, members map[string]bool) error {
	set := 0
	for _, present := range members {
		if present {
			set++
		}
	}
	if set != 1 {
		return fmt.Errorf("%s must set exactly one of %s", field, strings.Join(slices.Sorted(maps.Keys(members)), ", "))
	}
	return nil
}
