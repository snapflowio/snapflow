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

package blockdevice

import (
	"fmt"
	"regexp"
)

const (
	MaxSerialBytes  = 20
	KernelArgument  = "snapflow.disks="
	SerialSeparator = ","
	serialPattern   = `^[a-z0-9][a-z0-9-]*$`
)

//nolint:gochecknoglobals // compiled once for disk serial validation
var serialExpression = regexp.MustCompile(serialPattern)

func ValidateSerial(serial string) error {
	if len(serial) == 0 || len(serial) > MaxSerialBytes || !serialExpression.MatchString(serial) {
		return fmt.Errorf("disk serial %q must have 1-%d lowercase letters, digits or '-'", serial, MaxSerialBytes)
	}
	return nil
}
