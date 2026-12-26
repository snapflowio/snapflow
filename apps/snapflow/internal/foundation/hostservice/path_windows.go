// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package hostservice

import (
	"errors"
	"fmt"
	"path/filepath"
	"slices"
	"strings"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"
)

const (
	environmentKey       = `SYSTEM\CurrentControlSet\Control\Session Manager\Environment`
	pathValue            = "Path"
	pathEntryDescription = "machine PATH entry"
	environmentSetting   = "Environment"
	userLibrary          = "user32.dll"
	sendMessageTimeout   = "SendMessageTimeoutW"
	broadcastWindow      = 0xFFFF
	settingChangeMessage = 0x001A
	abortIfHung          = 0x0002
	broadcastTimeout     = 5 * time.Second
)

func addToPath(directory string) error {
	return updatePath(func(entries []string) []string {
		if slices.ContainsFunc(entries, samePath(directory)) {
			return entries
		}
		return append(entries, directory)
	})
}

func removeFromPath(directory string) (bool, error) {
	removed := false
	err := updatePath(func(entries []string) []string {
		kept := slices.DeleteFunc(slices.Clone(entries), samePath(directory))
		removed = len(kept) != len(entries)
		return kept
	})
	return removed, err
}

func updatePath(change func([]string) []string) (resultErr error) {
	key, err := registry.OpenKey(registry.LOCAL_MACHINE, environmentKey, registry.QUERY_VALUE|registry.SET_VALUE)
	if err != nil {
		return fmt.Errorf("open the machine environment: %w", err)
	}
	defer func() { resultErr = errors.Join(resultErr, key.Close()) }()
	current, valueType, err := key.GetStringValue(pathValue)
	if err != nil {
		return fmt.Errorf("read the machine PATH: %w", err)
	}
	entries := slices.DeleteFunc(strings.Split(current, string(filepath.ListSeparator)), func(entry string) bool {
		return strings.TrimSpace(entry) == ""
	})
	changed := change(entries)
	if slices.Equal(changed, entries) {
		return nil
	}
	updated := strings.Join(changed, string(filepath.ListSeparator))
	if valueType == registry.EXPAND_SZ {
		err = key.SetExpandStringValue(pathValue, updated)
	} else {
		err = key.SetStringValue(pathValue, updated)
	}
	if err != nil {
		return fmt.Errorf("write the machine PATH: %w", err)
	}
	return broadcastEnvironmentChange()
}

func samePath(directory string) func(string) bool {
	return func(entry string) bool {
		return strings.EqualFold(filepath.Clean(strings.Trim(entry, `" `)), filepath.Clean(directory))
	}
}

func broadcastEnvironmentChange() error {
	setting, err := windows.UTF16PtrFromString(environmentSetting)
	if err != nil {
		return fmt.Errorf("encode the environment change notice: %w", err)
	}
	var result uintptr
	sent, _, callErr := windows.NewLazySystemDLL(userLibrary).NewProc(sendMessageTimeout).Call(
		broadcastWindow, settingChangeMessage, 0, uintptr(unsafe.Pointer(setting)),
		abortIfHung, uintptr(milliseconds(broadcastTimeout)), uintptr(unsafe.Pointer(&result)),
	)
	if sent == 0 {
		return fmt.Errorf("announce the machine PATH change: %w", callErr)
	}
	return nil
}
