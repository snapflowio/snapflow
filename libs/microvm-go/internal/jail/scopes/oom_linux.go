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

package scopes

import "path/filepath"

const (
	memoryEventsFile = "memory.events"
	oomKillEvent     = "oom_kill"
)

type OOMWatch struct {
	events   string
	baseline uint64
}

func WatchOOM(pid int) (OOMWatch, error) {
	scope, err := scopeCgroup(pid)
	if err != nil {
		return OOMWatch{}, err
	}
	events := filepath.Join(scope, memoryEventsFile)
	baseline, err := readCounter(events, oomKillEvent)
	if err != nil {
		return OOMWatch{}, err
	}
	return OOMWatch{events: events, baseline: baseline}, nil
}

func WatchOwnScope() OOMWatch {
	return OOMWatch{events: filepath.Join(cgroupMountRoot, memoryEventsFile)}
}

func (watch OOMWatch) Fired() (bool, error) {
	if watch.events == "" {
		return false, nil
	}
	count, err := readCounter(watch.events, oomKillEvent)
	if err != nil {
		return false, err
	}
	return count > watch.baseline, nil
}
