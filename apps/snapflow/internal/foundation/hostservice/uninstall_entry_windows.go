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
	"io/fs"
	"math"
	"path/filepath"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"
)

//nolint:gochecknoglobals // the release build sets the signing publisher with -X
var publisher string

const (
	uninstallKey                     = `SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\` + ServiceUnit
	uninstallEntryDescription        = "Apps & features entry " + ServiceUnit
	bytesPerKibibyte                 = 1024
	settingOn                 uint32 = 1

	displayNameValue     = "DisplayName"
	displayVersionValue  = "DisplayVersion"
	publisherValue       = "Publisher"
	installLocationValue = "InstallLocation"
	uninstallStringValue = "UninstallString"
	displayIconValue     = "DisplayIcon"
	estimatedSizeValue   = "EstimatedSize"
	noModifyValue        = "NoModify"
	noRepairValue        = "NoRepair"
)

func installUninstallEntry(installation Installation) (resultErr error) {
	size, err := installedKibibytes(installation.Root)
	if err != nil {
		return err
	}
	key, _, err := registry.CreateKey(registry.LOCAL_MACHINE, uninstallKey, registry.SET_VALUE)
	if err != nil {
		return fmt.Errorf("create the %s: %w", uninstallEntryDescription, err)
	}
	defer func() { resultErr = errors.Join(resultErr, key.Close()) }()
	texts := map[string]string{
		displayNameValue:     ServiceUnit,
		displayVersionValue:  installation.Version,
		publisherValue:       publisher,
		installLocationValue: installation.Root,
		uninstallStringValue: windows.ComposeCommandLine([]string{installation.Command, uninstallCommand}),
		displayIconValue:     installation.Command,
	}
	for name, value := range texts {
		if err := setEntryText(key, name, value); err != nil {
			return fmt.Errorf("write %s of the %s: %w", name, uninstallEntryDescription, err)
		}
	}
	numbers := map[string]uint32{estimatedSizeValue: size, noModifyValue: settingOn, noRepairValue: settingOn}
	for name, value := range numbers {
		if err := key.SetDWordValue(name, value); err != nil {
			return fmt.Errorf("write %s of the %s: %w", name, uninstallEntryDescription, err)
		}
	}
	return nil
}

func setEntryText(key registry.Key, name, value string) error {
	if value != "" {
		return key.SetStringValue(name, value)
	}
	if err := key.DeleteValue(name); err != nil && !errors.Is(err, registry.ErrNotExist) {
		return err
	}
	return nil
}

func removeUninstallEntry() (bool, error) {
	err := registry.DeleteKey(registry.LOCAL_MACHINE, uninstallKey)
	if errors.Is(err, registry.ErrNotExist) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return true, nil
}

func installedKibibytes(root string) (uint32, error) {
	var total int64
	err := filepath.WalkDir(root, func(_ string, entry fs.DirEntry, walkErr error) error {
		if walkErr != nil || !entry.Type().IsRegular() {
			return walkErr
		}
		info, err := entry.Info()
		if err != nil {
			return err
		}
		total += info.Size()
		return nil
	})
	if err != nil {
		return 0, fmt.Errorf("measure the Snapflow installation %s: %w", root, err)
	}
	return uint32(min(total/bytesPerKibibyte, math.MaxUint32)), nil
}
