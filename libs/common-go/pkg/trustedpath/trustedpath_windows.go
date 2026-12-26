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

package trustedpath

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"unsafe"

	"golang.org/x/sys/windows"
)

const (
	privateAccess     = "O:BAD:P(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)"
	privateFileAccess = "D:P(A;;FA;;;SY)(A;;FA;;;BA)"

	replaceRights = windows.DELETE | windows.WRITE_DAC | windows.WRITE_OWNER | windows.GENERIC_ALL | fileDeleteChild
	directoryEdit = replaceRights | windows.GENERIC_WRITE | windows.FILE_WRITE_DATA
	fileEdit      = directoryEdit | windows.FILE_APPEND_DATA
	anyRight      = ^windows.ACCESS_MASK(0)

	fileDeleteChild = 0x40
)

func Create(path string, _ os.FileMode) error {
	path = filepath.Clean(path)
	parent := filepath.Dir(path)
	if _, err := os.Lstat(parent); errors.Is(err, os.ErrNotExist) {
		if err := Create(parent, 0); err != nil {
			return err
		}
	} else if err != nil {
		return fmt.Errorf("inspect %q: %w", parent, err)
	}
	if err := VerifyAncestors(parent); err != nil {
		return err
	}
	created, err := createPrivateDirectory(path)
	if err != nil || created {
		return err
	}
	if err := requireDirectory(path); err != nil {
		return err
	}
	return MakePrivate(path)
}

func VerifyPrivate(path string) error {
	descriptor, err := securityDescriptor(path)
	if err != nil {
		return fmt.Errorf("inspect the access list of %q: %w", path, err)
	}
	control, _, err := descriptor.Control()
	if err != nil {
		return fmt.Errorf("read the access list flags of %q: %w", path, err)
	}
	if control&windows.SE_DACL_PROTECTED == 0 {
		return fmt.Errorf("trusted path %q inherits access from its parent folder: %w", path, errUntrustedAccess)
	}
	return verifyDescriptor(path, descriptor, anyRight)
}

func MakePrivate(path string) error {
	err := VerifyPrivate(path)
	if !errors.Is(err, errUntrustedAccess) {
		return err
	}
	if err := verifyAccess(path, anyRight); err != nil {
		return fmt.Errorf("refuse to take over %q because an account other than SYSTEM and Administrators can open it; "+
			"remove it so Snapflow can create it again: %w", path, err)
	}
	if err := protect(path); err != nil {
		return err
	}
	return VerifyPrivate(path)
}

func protect(path string) error {
	info, err := os.Lstat(path)
	if err != nil {
		return fmt.Errorf("inspect %q: %w", path, err)
	}
	access := privateFileAccess
	if info.IsDir() {
		access = privateAccess
	}
	descriptor, err := windows.SecurityDescriptorFromString(access)
	if err != nil {
		return fmt.Errorf("describe private access: %w", err)
	}
	list, _, err := descriptor.DACL()
	if err != nil {
		return fmt.Errorf("read the private access list: %w", err)
	}
	if err := windows.SetNamedSecurityInfo(
		path, windows.SE_FILE_OBJECT, windows.DACL_SECURITY_INFORMATION|windows.PROTECTED_DACL_SECURITY_INFORMATION,
		nil, nil, list, nil,
	); err != nil {
		return fmt.Errorf("make %q private to SYSTEM and Administrators: %w", path, err)
	}
	return nil
}

func Own(path string) error {
	administrators, err := windows.CreateWellKnownSid(windows.WinBuiltinAdministratorsSid)
	if err != nil {
		return fmt.Errorf("identify the Administrators group: %w", err)
	}
	if err := windows.SetNamedSecurityInfo(
		path, windows.SE_FILE_OBJECT, windows.OWNER_SECURITY_INFORMATION, administrators, nil, nil, nil,
	); err != nil {
		return fmt.Errorf("give %q to Administrators: %w", path, err)
	}
	return nil
}

func Verify(path string, info fs.FileInfo) error {
	if info.IsDir() {
		return verifyAccess(path, directoryEdit)
	}
	return verifyAccess(path, fileEdit)
}

func VerifyOwner(path string, _ fs.FileInfo) error {
	return verifyAccess(path, replaceRights)
}

func Private(path string, _ fs.FileInfo) (bool, error) {
	user, err := windows.GetCurrentProcessToken().GetTokenUser()
	if err != nil {
		return false, fmt.Errorf("identify the current Windows account: %w", err)
	}
	err = verifyAccess(path, anyRight, user.User.Sid)
	if errors.Is(err, errUntrustedAccess) {
		return false, nil
	}
	return err == nil, err
}

func VerifyAncestors(path string) error {
	for candidate := filepath.Clean(path); ; candidate = filepath.Dir(candidate) {
		if err := requireDirectory(candidate); err != nil {
			return err
		}
		if err := verifyAccess(candidate, replaceRights); err != nil {
			return err
		}
		if filepath.Dir(candidate) == candidate {
			return nil
		}
	}
}

func createPrivateDirectory(path string) (bool, error) {
	name, err := windows.UTF16PtrFromString(path)
	if err != nil {
		return false, fmt.Errorf("encode %q: %w", path, err)
	}
	descriptor, err := windows.SecurityDescriptorFromString(privateAccess)
	if err != nil {
		return false, fmt.Errorf("describe private directory access: %w", err)
	}
	attributes := windows.SecurityAttributes{SecurityDescriptor: descriptor}
	attributes.Length = uint32(unsafe.Sizeof(attributes))
	err = windows.CreateDirectory(name, &attributes)
	if errors.Is(err, windows.ERROR_ALREADY_EXISTS) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("create private directory %q: %w", path, err)
	}
	return true, nil
}

func requireDirectory(path string) error {
	info, err := os.Lstat(path)
	if err != nil {
		return fmt.Errorf("inspect trusted path %q: %w", path, err)
	}
	if !info.IsDir() {
		return fmt.Errorf("trusted path %q is not a real directory", path)
	}
	return nil
}
