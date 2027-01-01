// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package text

import (
	"fmt"
	"strings"
	"time"

	"github.com/snapflowio/common-go/pkg/elevation"
)

const (
	StatusTitle       = "Machine status"
	LabelMachine      = "Machine"
	LabelOrganization = "Organization"
	LabelHostKey      = "Host key"
	LabelAPI          = "Control plane"
	LabelState        = "State"
	LabelScheduling   = "Scheduling"
	LabelWorkloads    = "Workloads"
	LabelCPU          = "CPU"
	LabelMemory       = "Memory"
	LabelDisk         = "Disk"
	LabelHealth       = "Health"
	LabelDaemon       = "Daemon"
	LabelService      = "Service"
	LabelRelease      = "Release"
	LabelUpdates      = "Updates"
	LabelPaymentHolds = "Payment holds"
	LabelEarnings     = "Earnings"
	LabelDashboard    = "Dashboard"
)

const (
	StateReady          = "online"
	StateInitializing   = "starting up"
	StateDraining       = "draining before maintenance"
	StateFailed         = "failed"
	StateDisabled       = "disabled by Snapflow"
	StateDecommissioned = "decommissioned"
	StateUnresponsive   = "unresponsive; the control plane has not heard from it recently"
	StateRevoked        = "revoked; Snapflow is required by law to stop service on this machine"
	StateUnknown        = "unknown to the control plane"
	StateUnreachable    = "the control plane is unreachable"
)

const (
	SchedulingAccepting  = "accepting new sandboxes"
	SchedulingPaused     = "paused; not accepting new sandboxes"
	SchedulingStaffPause = "paused by Snapflow; only Snapflow can resume it"
	SchedulingDraining   = "not accepting new sandboxes while draining"
	DaemonUnreachable    = "not reachable"
	ServiceActiveEnabled = "active, starts on boot"
	ServiceInactive      = "not running"
	ServiceDisabled      = "does not start on boot"
	ReleaseVerified      = "verified"
	ReleaseUnverified    = "not verified"
	ReleaseMissing       = "no release installed"
	PaymentHoldsNone     = "none"
	EarningsUnknown      = "no settlement document received yet"
	UpdatesUnknown       = "no update has run yet"
	NotEnrolledTitle     = "this machine is not enrolled with Snapflow yet"
	RecentErrorsTitle    = "Recent service errors"
	ProblemsTitle        = "Needs attention"
	HealthNoReports      = "no service reports yet"
	ListSeparator        = ", "
	DetailSeparator      = " - "
	UnitVCPU             = "vCPU"
	UnitGiB              = "GiB"
	UnitMiB              = "MiB"
)

const (
	DevelopmentService   = "the development daemon does not run as a system service"
	DevelopmentHint      = "use the Moon task " + DevelopmentServeTask + "; it installs the release and enrolls the machine when needed"
	UninstallDoneTitle   = "Snapflow services stopped and disabled"
	UninstallPurged      = "Snapflow state erased"
	EarningsUnpinnedHint = "nothing was changed; add a payout wallet in the dashboard and wait until `" + elevation.CommandPrefix + "snapflow status` shows it registered on-chain, then repeat"
	UpdateCurrent        = "This machine is up to date"
	UpdateDeferred       = "Update deferred by the control plane"
	UpdateRolloutBusy    = "other machines are updating; the update timer retries shortly"
	UpdateRolloutHalted  = "this release failed on other machines; Snapflow is looking into it"
	UpdateSkipped        = "Update skipped"
	UpdateAppliedTitle   = "Update applied and the machine is ready"
	UpdateResumeFailed   = "could not start the stopped Snapflow service:"
	windowClockLayout    = "15:04"
)

const (
	ReleaseResetDevelopmentOnly = "release reset is restricted to the development profile"
	ReleaseBundleRequired       = "the development profile installs the bundle given with --bundle"
	ReleaseBundleProductionOnly = "--bundle is accepted only by the development profile; production installs the newest signed release"
	SystemFilesProductionOnly   = "system files are installed only for the production profile"
	SystemFilesShort            = "Install the active release's systemd units and system configuration"
	PrepareEngineShort          = "Install the isolation engine this release runs workloads with and print the isolation of this machine"
	ReleaseVerifiedTitle        = "The active release is verified"
	ReleaseInstalledTitle       = "Release installed and verified"
	ReleaseResetDone            = "Development release state removed"
	ReleaseVerifyFailed         = "verify the active Snapflow release"
	ReleaseResetFailed          = "remove the development release state"
	ReleaseInstallFailed        = "install the Snapflow release"
	UninstallStopped            = "uninstall stopped"
	UninstallStoppedHint        = "fix the cause above and rerun the same uninstall command; it is safe to repeat"
	UpdateStopped               = "update stopped"
	UpdateStoppedHint           = "`" + elevation.CommandPrefix + "snapflow status` shows the update state; the update timer retries in the next maintenance window, except for a release that failed on this machine"
)

const (
	UpdateStepRelease = "Downloading and checking the new release"
	UpdateStepGuest   = "Downloading what workloads need, this can take a few minutes"
	UpdateStepJobs    = "Waiting for running jobs to finish"
	UpdateStepRestart = "Restarting Snapflow on the new release"
	UpdateStepReady   = "Checking that the machine is ready"
	Working           = "Working"
	UpdateStepRestore = "The update failed; putting the previous release back"
)

func WorkloadCount(count int) string {
	if count == 1 {
		return "1 running"
	}
	return fmt.Sprintf("%d running", count)
}

func Usage(percent, allocated, total float64, unit string) string {
	return fmt.Sprintf("%.0f%% used, %g of %g %s allocated", percent, allocated, total, unit)
}

func UpdateSummary(phase, channel string) string {
	return fmt.Sprintf("%s, %s channel", phase, channel)
}

func UpdateOutsideWindow(startMinuteUTC, durationMinutes int) string {
	opens := time.Time{}.Add(time.Duration(startMinuteUTC) * time.Minute)
	closes := opens.Add(time.Duration(durationMinutes) * time.Minute)
	return fmt.Sprintf("outside the maintenance window %s-%s UTC",
		opens.Format(windowClockLayout), closes.Format(windowClockLayout))
}

func DownloadFile(number, count int) string {
	return fmt.Sprintf("File %d of %d", number, count)
}

func UpdateFailedBefore(version string) string {
	return fmt.Sprintf("release %s failed on this machine before; run `%ssnapflow update` to try it again", version, elevation.CommandPrefix)
}

func DaemonVersion(version string) string {
	return fmt.Sprintf("%s %s answering", Daemon, version)
}

func PaymentHolds(workloadIDs []string) string {
	return fmt.Sprintf("%d paused until Snapflow can pay for them: %s", len(workloadIDs), strings.Join(workloadIDs, ListSeparator))
}

func Optional(value *string) string {
	if value == nil {
		return ""
	}
	return *value
}

const (
	EarningsHeldTaxForm   = "sign your tax form in the dashboard to release them"
	EarningsHeldPayoutPin = "pin a payout wallet in the dashboard to release them"
	EarningsHeldReview    = "Snapflow is reviewing your account"
)

func EarningsSummary(unposted, locked, available string) string {
	return fmt.Sprintf("%s USDC not yet posted, %s locked, %s available", unposted, locked, available)
}

func EarningsHeld(summary, held, reason string) string {
	return fmt.Sprintf("%s, %s held (%s); held earnings never pause your customers", summary, held, reason)
}
