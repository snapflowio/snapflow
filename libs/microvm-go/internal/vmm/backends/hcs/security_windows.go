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
//
// Adapted from isolagent (https://github.com/kipinasoftware/isolagent),
// commit 95d6daca64d1199485b484bf447f733bf226322f, src/internal/vm/vm_windows.go,
// licensed under the Apache License, Version 2.0. Modified by Snapflow.

//go:build windows

package hcs

import (
	"encoding/binary"
	"fmt"

	"github.com/Microsoft/go-winio/pkg/guid"
	"golang.org/x/sys/windows"
)

const (
	ownerAccessFormat  = "D:P(A;;FA;;;SY)(A;;FA;;;%s)"
	workerAccessFormat = "(A;;FRFW;;;%s)"
	workerAccountParts = 4
	accountPartBytes   = 4
)

func ownerAccess() (string, error) {
	user, err := windows.GetCurrentProcessToken().GetTokenUser()
	if err != nil {
		return "", fmt.Errorf("read the current account: %w", err)
	}
	return fmt.Sprintf(ownerAccessFormat, user.User.Sid), nil
}

func consoleAccess(id guid.GUID) (string, error) {
	owner, err := ownerAccess()
	if err != nil {
		return "", err
	}
	return owner + fmt.Sprintf(workerAccessFormat, workerAccount(id)), nil
}

func workerAccount(id guid.GUID) string {
	identity := id.ToWindowsArray()
	var parts [workerAccountParts]uint32
	for index := range parts {
		parts[index] = binary.LittleEndian.Uint32(identity[index*accountPartBytes:])
	}
	return fmt.Sprintf("S-1-5-83-1-%d-%d-%d-%d", parts[0], parts[1], parts[2], parts[3])
}
