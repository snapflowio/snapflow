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

package guestinit

import (
	"fmt"
	"slices"
	"strconv"
	"strings"

	"github.com/moby/sys/user"
	"github.com/snapflowio/microvm-go/internal/guest/config"
)

const (
	rootUserHome    = "/root"
	unknownUserHome = "/"
)

type workloadIdentity struct {
	uid    uint32
	gid    uint32
	groups []uint32
	home   string
}

func resolveWorkloadIdentity(platform guestconfig.Platform, userSpec string) (workloadIdentity, error) {
	spec := strings.TrimSpace(userSpec)
	if spec == "" {
		return workloadIdentity{}, fmt.Errorf("workload OS user is required")
	}
	resolved, err := user.GetExecUserPath(
		spec,
		&user.ExecUser{Uid: 0, Gid: 0},
		"/etc/passwd",
		"/etc/group",
	)
	if err != nil {
		return workloadIdentity{}, fmt.Errorf("resolve workload OS user %q: %w", spec, err)
	}
	if resolved.Uid < 0 || resolved.Gid < 0 {
		return workloadIdentity{}, fmt.Errorf("workload OS user %q resolved to a negative user or group identifier", spec)
	}
	if err := checkIdentity(platform, spec, resolved.Uid, resolved.Gid); err != nil {
		return workloadIdentity{}, err
	}
	groups := make([]uint32, 0, len(resolved.Sgids))
	seen := make(map[int]struct{}, len(resolved.Sgids))
	for _, groupID := range resolved.Sgids {
		if groupID < 0 {
			return workloadIdentity{}, fmt.Errorf("workload OS user %q resolved to a negative supplementary group identifier", spec)
		}
		if groupID == resolved.Gid {
			continue
		}
		if _, exists := seen[groupID]; exists {
			continue
		}
		seen[groupID] = struct{}{}
		groups = append(groups, uint32(groupID))
	}
	home := strings.TrimSpace(resolved.Home)
	switch {
	case home != "":
	case resolved.Uid == 0:
		home = rootUserHome
	default:
		home = unknownUserHome
	}
	return workloadIdentity{
		uid:    uint32(resolved.Uid),
		gid:    uint32(resolved.Gid),
		groups: groups,
		home:   home,
	}, nil
}

func checkNumericUser(platform guestconfig.Platform, userSpec string) error {
	for identifier := range strings.SplitSeq(userSpec, ":") {
		number, err := strconv.Atoi(identifier)
		if err != nil {
			continue
		}
		if err := checkIdentity(platform, userSpec, number); err != nil {
			return err
		}
	}
	return nil
}

func checkIdentity(platform guestconfig.Platform, userSpec string, identifiers ...int) error {
	if platform.HostProvided && slices.Max(identifiers) >= guestconfig.ProvidedIdentityLimit {
		return fmt.Errorf("workload OS user %q is not supported: this machine runs containers with gVisor, where user and group IDs go up to %d", userSpec, guestconfig.ProvidedIdentityLimit-1)
	}
	return nil
}

func environmentWithDefault(environment []string, name, value string) []string {
	prefix := name + "="
	for _, value := range environment {
		if strings.HasPrefix(value, prefix) {
			return environment
		}
	}
	return append(slices.Clone(environment), prefix+value)
}
