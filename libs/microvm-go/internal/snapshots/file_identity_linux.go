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

package snapshots

import (
	"fmt"

	"github.com/snapflowio/microvm-go/internal/instancestore"
	"golang.org/x/sys/unix"
)

func fileIdentity(path string) (instancestore.FileIdentity, error) {
	var info unix.Stat_t
	if err := unix.Stat(path, &info); err != nil {
		return instancestore.FileIdentity{}, fmt.Errorf("inspect %s: %w", path, err)
	}
	return instancestore.FileIdentity{
		Device:        info.Dev,
		Inode:         info.Ino,
		SizeBytes:     info.Size,
		ModifiedNanos: info.Mtim.Nano(),
	}, nil
}
