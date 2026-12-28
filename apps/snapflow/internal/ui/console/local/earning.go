// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package local

import (
	"slices"
	"strings"

	"github.com/snapflowio/common-go/pkg/deployment"
	"github.com/snapflowio/snapflow/internal/agent/doctor"
	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/foundation/hostservice"
	"github.com/snapflowio/snapflow/internal/install"
	"github.com/snapflowio/snapflow/internal/ui/cli/text"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	EarningService       = "service"
	EarningConnection    = "connection"
	EarningQualification = "qualification"
	EarningListing       = "listing"
	EarningPayouts       = "payouts"
	EarningRelease       = "release"
)

type EarningCheck struct {
	Name   string             `json:"name"`
	Status doctor.CheckStatus `json:"status"`
	Detail string             `json:"detail"`
	Fix    string             `json:"fix,omitempty"`
	FixURL string             `json:"fixUrl,omitempty"`
}

type earningInputs struct {
	result  *StatusResult
	profile config.Profile
	pages   dashboardPages
	machine *apiclient.MachineIdentityStatus
}

func (result *StatusResult) inspectEarning(profile config.Profile) {
	inputs := earningInputs{
		result: result, profile: profile, machine: result.ControlPlane,
		pages: newDashboardPages(profile, result.Registration.MachineID),
	}
	result.MachineURL = inputs.pages.machine()
	if !result.Registration.Registered {
		result.MachineURL = inputs.pages.addMachine()
	}
	result.Earning = []EarningCheck{
		inputs.service(), inputs.release(), inputs.connection(), inputs.qualification(), inputs.listing(), inputs.payouts(),
	}
	result.EarningReady = true
	for _, check := range result.Earning {
		if check.Status != doctor.CheckPassed {
			result.EarningReady = false
		}
	}
}

func passed(name, detail string) EarningCheck {
	return EarningCheck{Name: name, Status: doctor.CheckPassed, Detail: detail}
}

func waiting(name, detail string) EarningCheck {
	return EarningCheck{Name: name, Status: doctor.CheckPending, Detail: detail}
}

func blocked(name, detail, fix, fixURL string) EarningCheck {
	return EarningCheck{Name: name, Status: doctor.CheckFailed, Detail: detail, Fix: fix, FixURL: fixURL}
}

func (inputs earningInputs) serviceFix() string {
	if inputs.profile.Name == deployment.Development {
		return text.DevelopmentServiceFix
	}
	return text.ServiceFix
}

func (inputs earningInputs) service() EarningCheck {
	if status := inputs.result.Service; status != nil && !status.Active {
		return blocked(EarningService, text.ServiceState(hostservice.ServiceUnit, status.ActiveState, status.SubState),
			inputs.serviceFix(), "")
	}
	daemon := inputs.result.Daemon
	if !daemon.Reachable {
		return blocked(EarningService, daemon.Error, inputs.serviceFix(), "")
	}
	if status := inputs.result.Service; status != nil && !status.Enabled {
		return EarningCheck{
			Name: EarningService, Status: doctor.CheckPending, Detail: text.ServiceNoBoot, Fix: text.ServiceBootFix,
		}
	}
	return passed(EarningService, text.DaemonVersion(daemon.Version))
}

func (inputs earningInputs) release() EarningCheck {
	status := inputs.result.Release
	if !status.Verified {
		detail := status.VerificationError
		if status.Active == nil {
			detail = text.WithReason(text.ReleaseMissing, detail)
		}
		return blocked(EarningRelease, detail, text.ReleaseReinstallFix, inputs.pages.software())
	}
	if update := inputs.result.Update; update.Phase == install.UpdatePhaseFailed {
		return blocked(EarningRelease, text.ReleaseUpdateFailed+update.LastFailure, text.ReleaseUpdateFix,
			inputs.pages.software())
	}
	return passed(EarningRelease, text.ReleaseSummary(status.VerifiedVersion))
}

func (inputs earningInputs) connection() EarningCheck {
	registration := inputs.result.Registration
	if registration.NeedsEnrollment {
		return blocked(EarningConnection, registration.Error, text.AddMachineHint, inputs.pages.addMachine())
	}
	machine := inputs.machine
	if machine == nil {
		if !registration.Registered {
			return waiting(EarningConnection, text.ConnectionUnknown)
		}
		return blocked(EarningConnection, text.WithReason(text.StateUnreachable, inputs.result.ControlPlaneError),
			text.ConnectionFix(registration.ControlPlane), "")
	}
	reason := text.Optional(machine.ReadinessReason)
	switch machine.State {
	case apiclient.MachineStateReady:
		return passed(EarningConnection, text.StateReady)
	case apiclient.MachineStateInitializing:
		return waiting(EarningConnection, text.WithReason(text.StateInitializing, reason))
	case apiclient.MachineStateDraining:
		return waiting(EarningConnection, text.StateDraining)
	case apiclient.MachineStateUnresponsive:
		return blocked(EarningConnection, text.StateUnresponsive, text.ConnectionFixHealth, inputs.pages.health())
	case apiclient.MachineStateDisabled:
		return blocked(EarningConnection, text.WithReason(text.StateDisabled, reason), text.ConnectionFixDisabled,
			inputs.pages.machine())
	case apiclient.MachineStateDecommissioned:
		return blocked(EarningConnection, text.StateDecommissioned, text.AddMachineHint, inputs.pages.addMachine())
	case apiclient.MachineStateRevoked:
		return blocked(EarningConnection, text.StateRevoked, text.AddMachineHint, inputs.pages.addMachine())
	case apiclient.MachineStateFailed:
		return blocked(EarningConnection, text.WithReason(text.StateFailed, reason), text.ConnectionFixFailed,
			inputs.pages.health())
	default:
		return waiting(EarningConnection, text.StateUnknown)
	}
}

func (inputs earningInputs) qualification() EarningCheck {
	machine := inputs.machine
	if machine == nil {
		return waiting(EarningQualification, text.UnknownWhileOffline)
	}
	reason := text.Optional(machine.ReadinessReason)
	failing := failedRequirements(machine.Diagnostics)
	switch machine.EnrollmentPhase {
	case apiclient.MachineEnrollmentPhaseConnecting:
		return waiting(EarningQualification, text.QualificationConnecting)
	case apiclient.MachineEnrollmentPhaseConnected:
		return inputs.qualifying(waiting(EarningQualification, text.QualificationWaiting), failing)
	case apiclient.MachineEnrollmentPhaseBenchmarking:
		return inputs.qualifying(waiting(EarningQualification, text.QualificationRunning), failing)
	case apiclient.MachineEnrollmentPhaseBenchmarkDeferred:
		return inputs.qualifying(inputs.benchmarkDeferred(), failing)
	case apiclient.MachineEnrollmentPhaseAwaitingApproval:
		return EarningCheck{
			Name: EarningQualification, Status: doctor.CheckPending, Detail: text.QualificationApproval,
			Fix: text.QualificationNoAction,
		}
	case apiclient.MachineEnrollmentPhaseReadyToList, apiclient.MachineEnrollmentPhaseListed:
		return inputs.qualifying(inputs.benchmarkPassed(), failing)
	case apiclient.MachineEnrollmentPhaseBenchmarkFailed:
		return inputs.benchmarkFailed(reason, failing)
	case apiclient.MachineEnrollmentPhaseBenchmarkExpired:
		return blocked(EarningQualification, text.QualificationExpired, text.QualificationRenewFix, inputs.pages.health())
	case apiclient.MachineEnrollmentPhaseRestricted:
		return blocked(EarningQualification, text.WithReason(text.QualificationRestricted, reason),
			text.QualificationTrustFix, inputs.pages.trust())
	case apiclient.MachineEnrollmentPhaseUnresponsive:
		return blocked(EarningQualification, text.QualificationStopped, text.ConnectionFixHealth, inputs.pages.health())
	case apiclient.MachineEnrollmentPhaseDecommissioned:
		return blocked(EarningQualification, text.QualificationRetired, text.AddMachineHint, inputs.pages.addMachine())
	default:
		return inputs.qualificationFailed(text.QualificationFailed, reason, failing)
	}
}

func (inputs earningInputs) qualifying(progress EarningCheck, failing []string) EarningCheck {
	if len(failing) > 0 {
		return inputs.qualificationFailed(progress.Detail, "", failing)
	}
	return progress
}

func (inputs earningInputs) qualificationFailed(summary, reason string, failing []string) EarningCheck {
	detail := text.WithReason(summary, reason)
	if len(failing) > 0 {
		detail = text.WithReason(detail, text.FailedRequirements(failing))
	}
	return blocked(EarningQualification, detail, text.QualificationDoctorFix, inputs.pages.health())
}

func (inputs earningInputs) latestBenchmark() *apiclient.MachineBenchmark {
	if inputs.machine == nil || inputs.machine.Marketplace == nil {
		return nil
	}
	return inputs.machine.Marketplace.LatestBenchmark
}

func (inputs earningInputs) benchmarkDeferred() EarningCheck {
	benchmark := inputs.latestBenchmark()
	if benchmark == nil || benchmark.Deferral == nil {
		return waiting(EarningQualification, text.QualificationDeferred)
	}
	return EarningCheck{
		Name: EarningQualification, Status: doctor.CheckPending,
		Detail: text.BenchmarkDeferred(text.QualificationDeferred, benchmark.Deferral.Summary, benchmark.NextAttemptAt),
		Fix:    benchmark.Deferral.Fix,
	}
}

func (inputs earningInputs) benchmarkPassed() EarningCheck {
	detail := text.QualificationPassed
	if marketplace := inputs.machine.Marketplace; marketplace != nil {
		detail = text.BenchmarkExpires(detail, marketplace.BenchmarkExpiresAt)
	}
	benchmark := inputs.latestBenchmark()
	if benchmark == nil || benchmark.Deferral == nil {
		return passed(EarningQualification, detail)
	}
	return EarningCheck{
		Name: EarningQualification, Status: doctor.CheckPassed,
		Detail: text.WithReason(detail,
			text.BenchmarkDeferred(text.QualificationRenewal, benchmark.Deferral.Summary, benchmark.NextAttemptAt)),
		Fix: benchmark.Deferral.Fix,
	}
}

func (inputs earningInputs) benchmarkFailed(reason string, failing []string) EarningCheck {
	benchmark := inputs.latestBenchmark()
	if benchmark == nil || len(benchmark.Failures) == 0 {
		return inputs.qualificationFailed(text.QualificationBenchmark, reason, failing)
	}
	summaries := make([]string, 0, len(benchmark.Failures))
	fixes := make([]string, 0, len(benchmark.Failures))
	for _, failure := range benchmark.Failures {
		summaries = append(summaries, failure.Summary)
		if !slices.Contains(fixes, failure.Fix) {
			fixes = append(fixes, failure.Fix)
		}
	}
	return blocked(EarningQualification, text.WithReasons(text.QualificationBenchmark, summaries),
		strings.Join(fixes, text.FixSeparator), inputs.pages.health())
}

func failedRequirements(diagnostics *apiclient.MachineDiagnostics) []string {
	if diagnostics == nil {
		return nil
	}
	var failing []string
	for _, check := range diagnostics.Checks {
		if check.Required && check.Status == apiclient.MachineDiagnosticStatusFailed {
			failing = append(failing, check.Name)
		}
	}
	return failing
}

func (inputs earningInputs) listing() EarningCheck {
	machine := inputs.machine
	if machine == nil {
		return waiting(EarningListing, text.UnknownWhileOffline)
	}
	if machine.EnrollmentPhase != apiclient.MachineEnrollmentPhaseReadyToList &&
		machine.EnrollmentPhase != apiclient.MachineEnrollmentPhaseListed {
		return waiting(EarningListing, text.ListingNotYet)
	}
	marketplace := machine.Marketplace
	if marketplace == nil {
		return blocked(EarningListing, text.ListingMissing, text.ListingFix, inputs.pages.listing())
	}
	reasons := text.TierReasons(marketplace.Reasons)
	switch {
	case marketplace.Visibility == apiclient.ListingVisibilityPrivate:
		return blocked(EarningListing, text.WithReasons(text.ListingPrivate, reasons), text.ListingFix,
			inputs.pages.listing())
	case marketplace.Offered:
		return passed(EarningListing, text.ListingOffered(string(marketplace.Tier), reasons))
	case machine.StaffPauseReason != nil:
		return blocked(EarningListing, text.WithReason(text.ListingStaffPause, *machine.StaffPauseReason),
			text.ListingStaffPauseFix, "")
	case machine.Unschedulable || machine.Draining:
		return blocked(EarningListing, text.WithReasons(text.ListingPaused, reasons), text.ListingResume,
			inputs.pages.listing())
	case len(reasons) == 0:
		return waiting(EarningListing, text.ListingPending)
	default:
		return blocked(EarningListing, text.WithReasons(text.ListingHeldBack, reasons), text.ListingTrustFix,
			inputs.pages.trust())
	}
}

func (inputs earningInputs) payouts() EarningCheck {
	if domains := inputs.result.PayoutsDomain; domains != nil && domains.Offered != nil {
		pinned, offered := domains.Pinned, *domains.Offered
		return blocked(EarningPayouts,
			text.PayoutsContractUnapproved(pinned.ChainID, pinned.VerifyingContract.Hex(), offered.ChainID, offered.VerifyingContract.Hex()),
			text.PayoutsContractAcceptFix(offered.ChainID, offered.VerifyingContract.Hex()), "")
	}
	if pinned := inputs.result.PayoutAddress; pinned != nil && pinned.Offered != nil {
		return blocked(EarningPayouts, text.PayoutsUnapproved(pinned.Pinned.Hex(), pinned.Offered.Hex()),
			text.PayoutsAcceptFix(pinned.Offered.Hex()), inputs.pages.payouts())
	}
	machine := inputs.machine
	if machine == nil {
		return waiting(EarningPayouts, text.UnknownWhileOffline)
	}
	switch machine.Payouts {
	case apiclient.PayoutReadinessReady:
		return inputs.onChainPayout(machine.PayoutState)
	case apiclient.PayoutReadinessBlocked:
		return blocked(EarningPayouts, text.PayoutsBlocked, text.PayoutsReview, inputs.pages.payouts())
	default:
		return blocked(EarningPayouts, text.PayoutsNotSetUp, text.PayoutsFix, inputs.pages.payouts())
	}
}

func (inputs earningInputs) onChainPayout(payoutState apiclient.MachinePayoutState) EarningCheck {
	hostAddress := inputs.result.Registration.HostAddress
	switch payoutState {
	case apiclient.MachinePayoutStatePinned:
		if pinned := inputs.result.PayoutAddress; pinned != nil {
			return passed(EarningPayouts, text.PayoutsPinned(pinned.Pinned.Hex(), hostAddress))
		}
		return passed(EarningPayouts, text.PayoutsRegistered(hostAddress))
	case apiclient.MachinePayoutStateRegistering:
		return waiting(EarningPayouts, text.PayoutsRegistering)
	case apiclient.MachinePayoutStateChangePending:
		return waiting(EarningPayouts, text.PayoutsChangePending)
	case apiclient.MachinePayoutStateUnapprovedChange:
		return blocked(EarningPayouts, text.PayoutsAlarm, text.PayoutsCancelFix, inputs.pages.payouts())
	default:
		return waiting(EarningPayouts, text.PayoutsUnregistered)
	}
}
