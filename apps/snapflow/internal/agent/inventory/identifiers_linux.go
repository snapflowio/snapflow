// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package inventory

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path"
	"strings"
	"syscall"

	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	blockDevicesPath      = "sys/block"
	blockDeviceLink       = "device"
	blockDeviceSerial     = "serial"
	blockDeviceUnitSerial = "vpd_pg80"
	blockDeviceWorldWide  = "wwid"
	unitSerialLengthIndex = 3
	unitSerialHeaderBytes = 4
	blockDeviceRemovable  = "removable"
	removableFlag         = "1"
	usbPathSegment        = "/usb"
	systemRoot            = "/"
	swapsPath             = "proc/swaps"
	devicePrefix          = "/dev/"
)

type systemFiles struct {
	root fs.FS
}

func hostIdentifiers() identifierSource {
	return systemFiles{root: os.DirFS(systemRoot)}
}

func (system systemFiles) identifiers() (map[apiclient.FingerprintKind][]string, error) {
	values := map[apiclient.FingerprintKind][]string{}
	for kind, path := range dmiIdentifiers() {
		value, err := readIdentifier(system.root, path)
		if err != nil {
			return nil, err
		}
		values[kind] = []string{value}
	}
	disks, err := readDiskIdentities(system.root)
	if err != nil {
		return nil, err
	}
	values[apiclient.FingerprintKindDiskSerial] = disks.serials
	values[apiclient.FingerprintKindDiskWwid] = disks.worldWideNames
	return values, nil
}

func dmiIdentifiers() map[apiclient.FingerprintKind]string {
	return map[apiclient.FingerprintKind]string{
		apiclient.FingerprintKindSmbiosUuid:  "sys/class/dmi/id/product_uuid",
		apiclient.FingerprintKindBoardSerial: "sys/class/dmi/id/board_serial",
	}
}

func readIdentifier(system fs.FS, name string) (string, error) {
	content, err := fs.ReadFile(system, name)
	if identifierAbsent(err) {
		return "", nil
	}
	if err != nil {
		return "", fmt.Errorf("read host identifier %s: %w", name, err)
	}
	return strings.TrimSpace(string(content)), nil
}

func identifierAbsent(err error) bool {
	return errors.Is(err, fs.ErrNotExist) || errors.Is(err, syscall.ENXIO) || errors.Is(err, syscall.EINVAL)
}

type diskIdentities struct {
	serials        []string
	worldWideNames []string
}

func readDiskIdentities(system fs.FS) (diskIdentities, error) {
	devices, err := fs.ReadDir(system, blockDevicesPath)
	if errors.Is(err, fs.ErrNotExist) {
		return diskIdentities{}, nil
	}
	if err != nil {
		return diskIdentities{}, fmt.Errorf("list host block devices: %w", err)
	}
	swapDisks, err := readSwapDisks(system)
	if err != nil {
		return diskIdentities{}, err
	}
	var disks diskIdentities
	for _, device := range devices {
		if swapDisks[device.Name()] {
			continue
		}
		devicePath := path.Join(blockDevicesPath, device.Name())
		removable, err := removableDisk(system, devicePath)
		if err != nil {
			return diskIdentities{}, err
		}
		if removable {
			continue
		}
		serial, err := readDiskSerial(system, devicePath)
		if err != nil {
			return diskIdentities{}, err
		}
		worldWideName, err := readDiskAttribute(system, devicePath, blockDeviceWorldWide)
		if err != nil {
			return diskIdentities{}, err
		}
		disks.serials = appendPresent(disks.serials, serial)
		disks.worldWideNames = appendPresent(disks.worldWideNames, worldWideName)
	}
	return disks, nil
}

func readSwapDisks(system fs.FS) (map[string]bool, error) {
	content, err := fs.ReadFile(system, swapsPath)
	if errors.Is(err, fs.ErrNotExist) {
		return map[string]bool{}, nil
	}
	if err != nil {
		return nil, fmt.Errorf("read host swap devices: %w", err)
	}
	disks := map[string]bool{}
	for _, line := range strings.Split(string(content), "\n") {
		fields := strings.Fields(line)
		if len(fields) > 0 && strings.HasPrefix(fields[0], devicePrefix) {
			disks[strings.TrimPrefix(fields[0], devicePrefix)] = true
		}
	}
	return disks, nil
}

func readDiskAttribute(system fs.FS, devicePath, attribute string) (string, error) {
	for _, owner := range []string{path.Join(devicePath, blockDeviceLink), devicePath} {
		value, err := readIdentifier(system, path.Join(owner, attribute))
		if err != nil || value != "" {
			return value, err
		}
	}
	return "", nil
}

func appendPresent(values []string, value string) []string {
	if value == "" {
		return values
	}
	return append(values, value)
}

func removableDisk(system fs.FS, devicePath string) (bool, error) {
	flag, err := readIdentifier(system, path.Join(devicePath, blockDeviceRemovable))
	if err != nil || flag == removableFlag {
		return flag == removableFlag, err
	}
	target, err := fs.ReadLink(system, devicePath)
	if errors.Is(err, fs.ErrNotExist) || errors.Is(err, fs.ErrInvalid) || errors.Is(err, syscall.EINVAL) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("resolve host block device %s: %w", devicePath, err)
	}
	return strings.Contains(target, usbPathSegment), nil
}

func readDiskSerial(system fs.FS, devicePath string) (string, error) {
	serial, err := readDiskAttribute(system, devicePath, blockDeviceSerial)
	if err != nil || serial != "" {
		return serial, err
	}
	page, err := fs.ReadFile(system, path.Join(devicePath, blockDeviceLink, blockDeviceUnitSerial))
	if identifierAbsent(err) {
		return "", nil
	}
	if err != nil {
		return "", fmt.Errorf("read host disk unit serial %s: %w", devicePath, err)
	}
	return unitSerial(page), nil
}

func unitSerial(page []byte) string {
	if len(page) < unitSerialHeaderBytes {
		return ""
	}
	end := min(len(page), unitSerialHeaderBytes+int(page[unitSerialLengthIndex]))
	return strings.TrimSpace(string(page[unitSerialHeaderBytes:end]))
}
