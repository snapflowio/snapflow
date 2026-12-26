// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package local

import (
	"context"
	"errors"

	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/install"
	"github.com/snapflowio/snapflow/internal/supplychain/release"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const recentErrorLimit = 5

type RegistrationStatus struct {
	Registered      bool   `json:"registered"`
	MachineID       string `json:"machineId,omitempty"`
	OrganizationID  string `json:"organizationId,omitempty"`
	HostAddress     string `json:"hostAddress,omitempty"`
	ControlPlane    string `json:"controlPlane,omitempty"`
	Error           string `json:"error,omitempty"`
	NeedsEnrollment bool   `json:"needsEnrollment,omitempty"`
}

type ReleaseStatus struct {
	Active            *install.ReleaseRecord `json:"active,omitempty"`
	Previous          *install.ReleaseRecord `json:"previous,omitempty"`
	Verified          bool                   `json:"verified"`
	VerifiedVersion   string                 `json:"verifiedVersion,omitempty"`
	VerificationError string                 `json:"verificationError,omitempty"`
}

type StatusResult struct {
	Profile           string                           `json:"profile"`
	Ready             bool                             `json:"ready"`
	Registration      RegistrationStatus               `json:"registration"`
	ControlPlane      *apiclient.MachineIdentityStatus `json:"controlPlane,omitempty"`
	ControlPlaneError string                           `json:"controlPlaneError,omitempty"`
	Earning           []EarningCheck                   `json:"earning"`
	EarningReady      bool                             `json:"earningReady"`
	MachineURL        string                           `json:"machineUrl,omitempty"`
	Daemon            DaemonStatus                     `json:"daemon"`
	Release           ReleaseStatus                    `json:"release"`
	Update            install.UpdateStatus             `json:"update"`
	Service           *ServiceStatus                   `json:"service,omitempty"`
	RecentErrors      []string                         `json:"recentErrors"`
	PaymentHolds      []state.WorkloadPaymentHold      `json:"paymentHolds"`
	PayoutAddress     *state.PayoutAddress             `json:"payoutAddress,omitempty"`
	PayoutsDomain     *state.PayoutsDomainPin          `json:"payoutsDomain,omitempty"`
	Earnings          *apiclient.MachineEarnings       `json:"earnings,omitempty"`
	DashboardURL      string                           `json:"dashboardUrl"`
	Errors            []string                         `json:"errors"`
}

type StatusConfig struct {
	Config  *config.Config
	Service *ServiceManager
	Version string
}

func Status(ctx context.Context, cfg StatusConfig) StatusResult {
	configuration := cfg.Config
	result := StatusResult{
		Profile: string(configuration.Profile.Name), Ready: true, RecentErrors: []string{},
		PaymentHolds: []state.WorkloadPaymentHold{}, DashboardURL: configuration.Profile.DashboardURL, Errors: []string{},
	}
	result.inspectRegistration(ctx, configuration)
	result.inspectPaymentHolds(ctx, configuration)
	result.inspectPayouts(ctx, configuration)
	result.inspectControlPlane(ctx, configuration, cfg.Version)
	result.inspectDaemon(ctx, configuration)
	result.inspectRelease(configuration)
	result.inspectUpdate(configuration)
	if cfg.Service != nil {
		result.inspectService(ctx, cfg.Service)
	}
	result.inspectEarning(configuration.Profile)
	return result
}

func (result *StatusResult) inspectRegistration(ctx context.Context, cfg *config.Config) {
	inspection, err := state.Inspect(ctx, cfg.Machine.StateDirectory)
	if err != nil {
		result.Registration.Error = err.Error()
		result.fail(err)
		return
	}
	result.Registration = registrationStatus(inspection)
}

func (result *StatusResult) inspectRelease(cfg *config.Config) {
	current, err := install.InspectState(cfg.Profile)
	if err != nil {
		result.Release.VerificationError = err.Error()
		result.fail(err)
		return
	}
	result.Release.Active = current.Active
	result.Release.Previous = current.Previous
	verified, verifyErr := release.LoadActive(cfg.Profile.InstallationRoot, true)
	if verifyErr != nil {
		result.Release.VerificationError = verifyErr.Error()
		result.fail(verifyErr)
		return
	}
	result.Release.Verified, result.Release.VerifiedVersion = true, verified.Manifest.Version
}

func (result *StatusResult) inspectUpdate(cfg *config.Config) {
	updateStatus, err := install.InspectUpdateStatus(cfg.Profile)
	if err != nil {
		result.fail(err)
		return
	}
	result.Update = updateStatus
	if updateStatus.Phase == install.UpdatePhaseFailed {
		result.fail(errors.New(updateStatus.LastFailure))
	}
}

func (result *StatusResult) inspectService(ctx context.Context, service *ServiceManager) {
	serviceStatus, err := service.Status(ctx)
	if err != nil {
		result.fail(err)
		return
	}
	result.Service = &serviceStatus
	if !serviceStatus.Active || !serviceStatus.Enabled {
		result.fail(errors.New("the Snapflow service is not active and enabled"))
	}
	recent, err := service.RecentErrors(ctx, recentErrorLimit)
	if err != nil {
		result.fail(err)
		return
	}
	result.RecentErrors = recent
}

func (result *StatusResult) fail(err error) {
	result.Ready = false
	result.Errors = append(result.Errors, err.Error())
}

func registrationStatus(inspection state.Inspection) RegistrationStatus {
	return RegistrationStatus{
		Registered: inspection.Registered,
		MachineID:  inspection.MachineID, OrganizationID: inspection.OrganizationID,
		HostAddress: inspection.HostAddress, ControlPlane: inspection.APIURL,
	}
}
