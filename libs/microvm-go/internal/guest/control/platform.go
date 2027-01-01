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

package guestcontrol

import (
	"os"
	"time"

	"github.com/snapflowio/microvm-go/internal/guest/config"
)

type filesystemQuiescer interface {
	Freeze() error
	Thaw() error
}

type guestSystem interface {
	quiescer(path string) filesystemQuiescer
	reseedRandom(seed []byte) error
	syncClock(machineTime time.Time) error
	applyIdentity(hostname, machineID string) error
	writeIdentityFiles(root *os.Root, hostname, hostnameAddress, machineID string) error
}

type platformSystem struct {
	platform guestconfig.Platform
}

func ApplyIdentity(hostname, machineID string) error {
	return platformSystem{}.applyIdentity(hostname, machineID)
}

func WriteIdentityFiles(root *os.Root, hostname, hostnameAddress, machineID string) error {
	return platformSystem{}.writeIdentityFiles(root, hostname, hostnameAddress, machineID)
}
