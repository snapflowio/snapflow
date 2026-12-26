// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package routes

import (
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/snapflowio/tunnel-go/protocol"
)

type MaintenancePage struct {
	ServiceID  uuid.UUID
	HTMLDigest string
	Stopped    bool
}

type maintenanceRoute struct {
	path string
	page MaintenancePage
}

func (snapshot *Snapshot) Maintenance(
	host string,
	path string,
	now time.Time,
) (MaintenancePage, bool) {
	if !snapshot.isCurrent(now) {
		return MaintenancePage{}, false
	}
	host = NormalizeHost(host)
	var selected maintenanceRoute
	for _, route := range snapshot.maintenanceByHost[host] {
		if PathMatches(route.path, path) && len(route.path) > len(selected.path) {
			selected = route
		}
	}
	if selected.path == "" {
		return MaintenancePage{}, false
	}
	for _, route := range snapshot.httpByHost[host] {
		if len(route.Policy.Path) <= len(selected.path) {
			break
		}
		if PathMatches(route.Policy.Path, path) {
			return MaintenancePage{}, false
		}
	}
	return selected.page, true
}

func (snapshot *Snapshot) addMaintenancePages(inputs []apiclient.EdgeMaintenancePage) {
	for index := range inputs {
		if err := snapshot.addMaintenancePage(&inputs[index]); err != nil {
			snapshot.reject(protocol.ProtocolHTTP, inputs[index].ServiceId.String(), err)
		}
	}
}

func (snapshot *Snapshot) addMaintenancePage(input *apiclient.EdgeMaintenancePage) error {
	page := MaintenancePage{ServiceID: input.ServiceId, Stopped: input.Stopped}
	if input.HtmlDigest != nil {
		page.HTMLDigest = *input.HtmlDigest
	}
	for _, route := range input.Routes {
		if !IsValidHostname(route.Hostname) || !validHTTPRoutePath(route.Path) {
			return errors.New("maintenance page route is invalid")
		}
		host := NormalizeHost(route.Hostname)
		snapshot.maintenanceByHost[host] = append(
			snapshot.maintenanceByHost[host],
			maintenanceRoute{path: route.Path, page: page},
		)
	}
	return nil
}
