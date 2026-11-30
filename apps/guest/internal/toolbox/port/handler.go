// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package port

import (
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strconv"

	"github.com/labstack/echo/v5"
	common_errors "github.com/snapflowio/common-go/pkg/errors"
)

const (
	PortParameter = "port"
	decimalBase   = 10
)

var errPortZero = errors.New("invalid port: must be between 1 and 65535")

type PortList struct {
	Ports []uint `json:"ports" validate:"required"`
} //	@name	PortList

type IsPortInUseResponse struct {
	IsInUse bool `json:"isInUse" validate:"required"`
} //	@name	IsPortInUseResponse

// @Summary		Get active ports
// @Description	List the TCP ports something listens on inside the sandbox, read when the request arrives
// @Tags			Ports
// @Produce		json
// @Success		200	{object}	PortList
// @Router			/port [get]
// @id				GetPorts
func GetPorts(c *echo.Context) error {
	listening, err := listeningPorts()
	if err != nil {
		return err
	}
	ports := PortList{Ports: make([]uint, 0, len(listening))}
	for port := range listening {
		ports.Ports = append(ports.Ports, uint(port))
	}
	slices.Sort(ports.Ports)
	return c.JSON(http.StatusOK, ports)
}

// @Summary		Check if port is in use
// @Description	Check whether something listens on a TCP port inside the sandbox
// @Tags			Ports
// @Produce		json
// @Param			port	path		int	true	"Port number (1-65535)"
// @Success		200		{object}	IsPortInUseResponse
// @Router			/port/{port}/in-use [get]
// @id				IsPortInUse
func IsPortInUse(c *echo.Context) error {
	port, err := strconv.ParseUint(c.Param(PortParameter), decimalBase, portBits)
	if err != nil {
		return common_errors.NewBadRequestError(fmt.Errorf("invalid port: %w", err))
	}
	if port == 0 {
		return common_errors.NewBadRequestError(errPortZero)
	}
	listening, err := listeningPorts()
	if err != nil {
		return err
	}
	_, inUse := listening[uint16(port)]
	return c.JSON(http.StatusOK, IsPortInUseResponse{IsInUse: inUse})
}
