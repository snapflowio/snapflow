// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package hostservice

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/snapflowio/common-go/pkg/trustedpath"
	"github.com/snapflowio/microvm-go/preflight"
	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/svc/mgr"
)

const (
	localSystemAccount   = "LocalSystem"
	privateDirectoryMode = 0o700

	serviceAccountDetail = "Snapflow runs as the LocalSystem service, the account its folder access, credential protection " +
		"and network confinement are built for"
	serviceAccountRemediation = "install Snapflow again so its service runs as LocalSystem; never run the daemon from a terminal"
	privateStateDetail        = "only SYSTEM and Administrators can open the machine state, credential and runtime folders, " +
		"and none of them inherits access from its parent"
	privateStateRemediation = "remove the folder named in the failure so Snapflow can create it again, then enroll again " +
		"if it held machine credentials"
)

func ApplyIsolation(context.Context, bool) (changed bool, err error) { return false, nil }

func IsolationRequirements(scope AccountScope, directories ...string) []preflight.Requirement {
	return []preflight.Requirement{
		requirement(CheckServiceAccount, serviceAccountDetail, serviceAccountRemediation, verifyServiceAccount(scope)),
		requirement(CheckPrivateState, privateStateDetail, privateStateRemediation, verifyPrivateDirectories(directories)),
	}
}

func requirement(check, detail, remediation string, err error) preflight.Requirement {
	result := preflight.Requirement{Check: check, Required: true, Met: err == nil, Detail: detail, Remediation: remediation}
	if err != nil {
		result.Detail = err.Error()
	}
	return result
}

func verifyServiceAccount(scope AccountScope) error {
	user, err := windows.GetCurrentProcessToken().GetTokenUser()
	if err != nil {
		return fmt.Errorf("identify the current Windows account: %w", err)
	}
	if user.User.Sid.IsWellKnown(windows.WinLocalSystemSid) {
		return nil
	}
	if scope == RunningService {
		return fmt.Errorf("the daemon runs as %s instead of LocalSystem", user.User.Sid)
	}
	err = withService(ServiceUnit, func(service *mgr.Service) error {
		configuration, err := service.Config()
		if err != nil {
			return fmt.Errorf("read the configuration of the %s service: %w", ServiceUnit, err)
		}
		if !strings.EqualFold(configuration.ServiceStartName, localSystemAccount) {
			return fmt.Errorf("the %s service runs as %s instead of LocalSystem", ServiceUnit, configuration.ServiceStartName)
		}
		return nil
	})
	if errors.Is(err, windows.ERROR_SERVICE_DOES_NOT_EXIST) {
		return nil
	}
	return err
}

func verifyPrivateDirectories(directories []string) error {
	failures := make([]error, 0, len(directories))
	for _, directory := range directories {
		if err := trustedpath.Create(directory, privateDirectoryMode); err != nil {
			failures = append(failures, err)
			continue
		}
		failures = append(failures, trustedpath.VerifyPrivate(directory))
	}
	return errors.Join(failures...)
}
