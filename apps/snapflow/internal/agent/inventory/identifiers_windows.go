// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package inventory

import (
	"fmt"
	"strings"

	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/yusufpapurcu/wmi"
)

const (
	systemQuery = "SELECT UUID FROM Win32_ComputerSystemProduct"
	boardQuery  = "SELECT SerialNumber FROM Win32_BaseBoard"
	diskQuery   = "SELECT SerialNumber FROM Win32_DiskDrive WHERE InterfaceType <> 'USB' AND MediaType = 'Fixed hard disk media'"
)

type systemProduct struct {
	UUID string
}

type serialDevice struct {
	SerialNumber *string
}

type managementInstrumentation struct{}

func hostIdentifiers() identifierSource {
	return managementInstrumentation{}
}

func (managementInstrumentation) identifiers() (map[apiclient.FingerprintKind][]string, error) {
	var products []systemProduct
	if err := wmi.Query(systemQuery, &products); err != nil {
		return nil, fmt.Errorf("read the host system identifier: %w", err)
	}
	systemIdentifiers := make([]string, 0, len(products))
	for _, product := range products {
		systemIdentifiers = append(systemIdentifiers, strings.ToLower(product.UUID))
	}
	boardSerials, err := deviceSerials(boardQuery)
	if err != nil {
		return nil, fmt.Errorf("read the host board serial: %w", err)
	}
	diskSerials, err := deviceSerials(diskQuery)
	if err != nil {
		return nil, fmt.Errorf("read the host disk serials: %w", err)
	}
	return map[apiclient.FingerprintKind][]string{
		apiclient.FingerprintKindSmbiosUuid:  systemIdentifiers,
		apiclient.FingerprintKindBoardSerial: boardSerials,
		apiclient.FingerprintKindDiskSerial:  diskSerials,
	}, nil
}

func deviceSerials(query string) ([]string, error) {
	var devices []serialDevice
	if err := wmi.Query(query, &devices); err != nil {
		return nil, err
	}
	serials := make([]string, 0, len(devices))
	for _, device := range devices {
		if device.SerialNumber != nil {
			serials = append(serials, *device.SerialNumber)
		}
	}
	return serials, nil
}
