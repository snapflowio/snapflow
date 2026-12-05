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

package preflight

import (
	"fmt"
	"os"
)

const kvmDevicePath = "/dev/kvm"

func CheckKVM() error {
	info, err := os.Stat(kvmDevicePath)
	if err != nil {
		return fmt.Errorf("%s is not available; expose the machine's KVM to boot microVM instances", kvmDevicePath)
	}
	if info.IsDir() {
		return fmt.Errorf("%s is a directory, expected device", kvmDevicePath)
	}
	file, err := os.OpenFile(kvmDevicePath, os.O_RDWR, 0)
	if err != nil {
		return fmt.Errorf("%s is not readable/writable by this user: %w", kvmDevicePath, err)
	}
	return file.Close()
}
