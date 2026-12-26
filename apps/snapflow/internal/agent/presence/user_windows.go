// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package presence

import (
	"errors"
	"fmt"
	"syscall"
	"unsafe"

	"golang.org/x/sys/windows"
)

const (
	powerLibrary         = "powrprof.dll"
	registerNotification = "PowerSettingRegisterNotification"
	removeNotification   = "PowerSettingUnregisterNotification"
	userPresenceSetting  = "{786E8A1D-B427-4344-9207-09E70BDCBEA9}"
	notifyByCallback     = 2
	userPresent          = 0
	callbackHandled      = 0
)

type powerSettingChange struct {
	setting windows.GUID
	_       uint32
	value   uint32
}

type notificationCallback struct {
	callback uintptr
	context  uintptr
}

func subscribe(report func(active bool)) (func() error, error) {
	setting, err := windows.GUIDFromString(userPresenceSetting)
	if err != nil {
		return nil, fmt.Errorf("parse the user presence setting: %w", err)
	}
	callback := &notificationCallback{
		callback: windows.NewCallback(func(_, _ uintptr, change *powerSettingChange) uintptr {
			if change != nil && change.setting == setting {
				report(change.value == userPresent)
			}
			return callbackHandled
		}),
	}
	library := windows.NewLazySystemDLL(powerLibrary)
	register, remove := library.NewProc(registerNotification), library.NewProc(removeNotification)
	if err := errors.Join(register.Find(), remove.Find()); err != nil {
		return nil, fmt.Errorf("find the Windows user presence functions: %w", err)
	}
	var registration uintptr
	status, _, callErr := syscall.SyscallN(
		register.Addr(), uintptr(unsafe.Pointer(&setting)), notifyByCallback,
		uintptr(unsafe.Pointer(callback)), uintptr(unsafe.Pointer(&registration)),
	)
	if status != 0 {
		return nil, fmt.Errorf("watch whether someone uses the computer: status %d: %w", status, callErr)
	}
	return func() error {
		status, _, callErr := syscall.SyscallN(remove.Addr(), registration)
		if status != 0 {
			return fmt.Errorf("stop watching whether someone uses the computer: status %d: %w", status, callErr)
		}
		return nil
	}, nil
}
