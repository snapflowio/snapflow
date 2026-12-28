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
	"path/filepath"
	"regexp"
	"strings"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"
)

const (
	displayAdapterClass      = "{4d36e968-e325-11ce-bfc1-08002be10318}"
	monitorClass             = "{4d36e96e-e325-11ce-bfc1-08002be10318}"
	sharedInterfaceClass     = "{064092b3-625e-43bf-9eb5-dc845897dd59}"
	deviceRelationProperties = "{4340a6c5-93fa-4706-972c-7b648008a5a7}"
	parentPropertyID         = 8
	currentProfile           = 0
	driverFilesValue         = "UserModeDriverName"
	driverVersionValue       = "DriverVersion"
	pciAddressForm           = "%04x:%02x:%02x.%x"
	pciDeviceIDForm          = hexPrefix + "%s"
	pciBusBits               = 8
	pciBusMask               = 1<<pciBusBits - 1
	pciDeviceBits            = 16
	pciFunctionMask          = 1<<pciDeviceBits - 1
)

var pciInstancePattern = regexp.MustCompile(`^PCI\\VEN_([0-9A-F]{4})&DEV_([0-9A-F]{4})&`)

type Adapter struct {
	PCIAddress     string
	PCIDeviceID    string
	Interface      string
	Driver         DriverVersion
	DriverFiles    string
	fault          error
	screens        int
	screensOnOther bool
}

func (a Adapter) DrawsScreen() bool {
	return a.screens > 0 || !a.screensOnOther
}

func NvidiaAdapters() ([]Adapter, error) {
	monitors, err := monitorsByAdapter()
	if err != nil {
		return nil, err
	}
	var adapters []Adapter
	err = eachDevice(displayAdapterClass, func(devices windows.DevInfo, device *windows.DevInfoData, instance string) error {
		match := pciInstancePattern.FindStringSubmatch(instance)
		if match == nil || !strings.EqualFold(match[1], nvidiaVendorID) {
			return nil
		}
		adapter, err := readAdapter(devices, device, instance)
		if errors.Is(err, windows.ERROR_NO_SUCH_DEVINST) {
			return nil
		}
		if err != nil {
			return fmt.Errorf("inspect GPU %s: %w", instance, err)
		}
		adapter.PCIDeviceID = fmt.Sprintf(pciDeviceIDForm, strings.ToLower(match[2]))
		adapter.screens = monitors.byAdapter[instance]
		adapter.screensOnOther = monitors.known && monitors.connected > adapter.screens
		adapters = append(adapters, adapter)
		return nil
	})
	return adapters, err
}

type connectedMonitors struct {
	byAdapter map[string]int
	connected int
	known     bool
}

func monitorsByAdapter() (connectedMonitors, error) {
	deviceProperties, err := windows.GUIDFromString(deviceRelationProperties)
	if err != nil {
		return connectedMonitors{}, fmt.Errorf("parse the device relation property: %w", err)
	}
	parentProperty := &windows.DEVPROPKEY{FmtID: windows.DEVPROPGUID(deviceProperties), PID: parentPropertyID}
	monitors := connectedMonitors{byAdapter: make(map[string]int), known: true}
	err = eachDevice(monitorClass, func(devices windows.DevInfo, device *windows.DevInfoData, instance string) error {
		value, err := windows.SetupDiGetDeviceProperty(devices, device, parentProperty)
		if errors.Is(err, windows.ERROR_NO_SUCH_DEVINST) {
			return nil
		}
		if err != nil {
			monitors.known = false
			return nil
		}
		if parent, isText := value.(string); isText && pciInstancePattern.MatchString(strings.ToUpper(parent)) {
			monitors.byAdapter[strings.ToUpper(parent)]++
			monitors.connected++
		}
		return nil
	})
	return monitors, err
}

func eachDevice(class string, visit func(windows.DevInfo, *windows.DevInfoData, string) error) (returnErr error) {
	guid, err := windows.GUIDFromString(class)
	if err != nil {
		return fmt.Errorf("parse device class %s: %w", class, err)
	}
	devices, err := windows.SetupDiGetClassDevsEx(&guid, "", 0, windows.DIGCF_PRESENT, 0, "")
	if err != nil {
		return fmt.Errorf("list the devices of class %s: %w", class, err)
	}
	defer func() { returnErr = errors.Join(returnErr, devices.Close()) }()
	for index := 0; ; index++ {
		device, err := devices.EnumDeviceInfo(index)
		if errors.Is(err, windows.ERROR_NO_MORE_ITEMS) {
			return nil
		}
		if err != nil {
			return fmt.Errorf("list the devices of class %s: %w", class, err)
		}
		instance, err := devices.DeviceInstanceID(device)
		if err != nil {
			return fmt.Errorf("identify a device of class %s: %w", class, err)
		}
		if err := visit(devices, device, strings.ToUpper(instance)); err != nil {
			return err
		}
	}
}

func readAdapter(devices windows.DevInfo, device *windows.DevInfoData, instance string) (Adapter, error) {
	bus, err := numberProperty(devices, device, windows.SPDRP_BUSNUMBER)
	if err != nil {
		return Adapter{}, fmt.Errorf("read the PCI bus: %w", err)
	}
	location, err := numberProperty(devices, device, windows.SPDRP_ADDRESS)
	if err != nil {
		return Adapter{}, fmt.Errorf("read the PCI slot: %w", err)
	}
	adapter := Adapter{
		PCIAddress: fmt.Sprintf(pciAddressForm, bus>>pciBusBits, bus&pciBusMask, location>>pciDeviceBits, location&pciFunctionMask),
	}
	adapter.fault = errors.Join(adapter.readDriver(devices, device), adapter.readInterface(instance))
	return adapter, nil
}

func (a *Adapter) readInterface(instance string) error {
	class, err := windows.GUIDFromString(sharedInterfaceClass)
	if err != nil {
		return fmt.Errorf("parse the shared GPU interface class: %w", err)
	}
	interfaces, err := windows.CM_Get_Device_Interface_List(instance, &class, windows.CM_GET_DEVICE_INTERFACE_LIST_PRESENT)
	if err != nil {
		return fmt.Errorf("read whether Windows can share the GPU: %w", err)
	}
	if len(interfaces) > 0 {
		a.Interface = interfaces[0]
	}
	return nil
}

func numberProperty(devices windows.DevInfo, device *windows.DevInfoData, property windows.SPDRP) (uint32, error) {
	value, err := devices.DeviceRegistryProperty(device, property)
	if err != nil {
		return 0, err
	}
	number, isNumber := value.(uint32)
	if !isNumber {
		return 0, fmt.Errorf("the property holds %T instead of a number", value)
	}
	return number, nil
}

func (a *Adapter) readDriver(devices windows.DevInfo, device *windows.DevInfoData) error {
	handle, err := devices.OpenDevRegKey(device, windows.DICS_FLAG_GLOBAL, currentProfile, windows.DIREG_DRV, windows.KEY_QUERY_VALUE)
	if err != nil {
		return fmt.Errorf("open the driver description: %w", err)
	}
	key := registry.Key(handle)
	files, _, filesErr := key.GetStringsValue(driverFilesValue)
	version, _, versionErr := key.GetStringValue(driverVersionValue)
	closeErr := key.Close()
	if errors.Is(filesErr, registry.ErrNotExist) {
		return closeErr
	}
	if err := errors.Join(filesErr, versionErr, closeErr); err != nil {
		return fmt.Errorf("read the driver description: %w", err)
	}
	if len(files) == 0 {
		return errors.New("the driver description lists no files")
	}
	a.DriverFiles = filepath.Dir(files[0])
	a.Driver, err = parseDriverVersion(version)
	return err
}
