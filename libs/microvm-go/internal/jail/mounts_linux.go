// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

//go:build linux

package jail

import (
	"path/filepath"
	"slices"
	"strings"
)

func (spec Spec) mounts() []bindMount {
	binds := make([]bindMount, 0, len(spec.Writable)+len(spec.ReadOnly)+1)
	for _, path := range spec.Writable {
		binds = append(binds, bindMount{path: path, writable: true})
	}
	for _, path := range slices.Concat(spec.ReadOnly, []string{spec.Executable}) {
		binds = append(binds, bindMount{path: path})
	}
	slices.SortStableFunc(binds, func(left, right bindMount) int { return strings.Compare(left.path, right.path) })
	result := make([]bindMount, 0, len(binds))
	for _, bind := range binds {
		if slices.ContainsFunc(result, func(existing bindMount) bool { return existing.covers(bind) }) {
			continue
		}
		result = append(result, bind)
	}
	return result
}

type bindMount struct {
	path     string
	writable bool
}

func (bind bindMount) covers(other bindMount) bool {
	within := other.path == bind.path || strings.HasPrefix(other.path, bind.path+string(filepath.Separator))
	return within && (bind.writable || !other.writable)
}
