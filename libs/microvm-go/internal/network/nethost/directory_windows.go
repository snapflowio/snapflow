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

package nethost

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/network/usernet"
	"golang.org/x/sys/windows"
)

const (
	controlSocketName  = "control.sock"
	streamSocketName   = "streams.sock"
	resolverSocketName = "dns.sock"
	logFileName        = "network.log"
	directoryAccess    = "D:P(A;OICI;FA;;;SY)(A;OICI;FA;;;%s)(A;OICI;FA;;;%s)S:(ML;OICI;NW;;;LW)"
)

func Sockets(directory string) usernet.Sockets {
	return usernet.Sockets{
		Control:  filepath.Join(directory, controlSocketName),
		Streams:  filepath.Join(directory, streamSocketName),
		Resolver: filepath.Join(directory, resolverSocketName),
	}
}

func prepareDirectory(directory string, account *windows.SID) error {
	if err := os.MkdirAll(directory, fileio.PrivateDirectory); err != nil {
		return fmt.Errorf("create the network directory: %w", err)
	}
	user, err := windows.GetCurrentProcessToken().GetTokenUser()
	if err != nil {
		return fmt.Errorf("identify the current Windows account: %w", err)
	}
	descriptor, err := windows.SecurityDescriptorFromString(fmt.Sprintf(directoryAccess, user.User.Sid, account))
	if err != nil {
		return fmt.Errorf("describe the network directory access: %w", err)
	}
	access, _, accessErr := descriptor.DACL()
	label, _, labelErr := descriptor.SACL()
	if err := errors.Join(accessErr, labelErr); err != nil {
		return fmt.Errorf("read the network directory access: %w", err)
	}
	if err := windows.SetNamedSecurityInfo(
		directory, windows.SE_FILE_OBJECT,
		windows.DACL_SECURITY_INFORMATION|windows.PROTECTED_DACL_SECURITY_INFORMATION|windows.LABEL_SECURITY_INFORMATION,
		nil, nil, access, label,
	); err != nil {
		return fmt.Errorf("protect the network directory: %w", err)
	}
	sockets := Sockets(directory)
	return errors.Join(
		fileio.Remove(sockets.Control, "stale network control socket"),
		fileio.Remove(sockets.Streams, "stale network stream socket"),
	)
}
