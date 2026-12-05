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
	"path/filepath"

	"github.com/snapflowio/microvm-go/internal/configdrive"
	"github.com/snapflowio/microvm-go/internal/guestcontrol"
)

func configureManagedHosts(cfg *configdrive.Config) error {
	entries := make([]guestcontrol.HostsEntry, len(cfg.Hosts))
	for index, entry := range cfg.Hosts {
		entries[index] = guestcontrol.HostsEntry{Address: entry.Address, Aliases: append([]string(nil), entry.Aliases...)}
	}
	if err := guestcontrol.WriteManagedHosts(filepath.Join(newRoot, "etc", "hosts"), entries); err != nil {
		return fmt.Errorf("configure managed hosts: %w", err)
	}
	return nil
}
