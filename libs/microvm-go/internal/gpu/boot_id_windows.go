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

//go:build windows

package gpu

import (
	"errors"
	"fmt"
	"strconv"

	"golang.org/x/sys/windows/registry"
)

const (
	bootCounterKey   = `SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management\PrefetchParameters`
	bootCounterValue = "BootId"
	decimalBase      = 10
)

func currentBootID() (string, error) {
	key, err := registry.OpenKey(registry.LOCAL_MACHINE, bootCounterKey, registry.QUERY_VALUE)
	if err != nil {
		return "", fmt.Errorf("open the Windows boot counter: %w", err)
	}
	counter, _, readErr := key.GetIntegerValue(bootCounterValue)
	if err := errors.Join(readErr, key.Close()); err != nil {
		return "", fmt.Errorf("read the Windows boot counter: %w", err)
	}
	return strconv.FormatUint(counter, decimalBase), nil
}
