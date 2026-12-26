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
	EarningTitle         = "Earning"
	EarningService       = "Snapflow service"
	EarningConnection    = "Control plane"
	EarningQualification = "Qualification"
	EarningListing       = "Marketplace listing"
	EarningPayouts       = "Payouts"
	EarningRelease       = "Snapflow release"
	EarningReady         = "Ready to earn: online, qualified, listed and paid out to a ready wallet"
	EarningOpenPrefix    = "open "
	EarningFixJoiner     = ": "
	FixSeparator         = " "
)

const (
	ServiceFix            = "start it with `" + ServiceStartCommand + "`; `" + ServiceLogsCommand + "` shows why it stopped"
	ServiceBootFix        = "run `" + ServiceEnableCommand + "` so it starts again after a reboot"
	ServiceNoBoot         = "running, but does not start on boot"
	DevelopmentServiceFix = "run `" + DevelopmentServeTask + "`"

	ConnectionUnknown     = "not checked; the machine has no readable enrollment"
	ConnectionFixHealth   = "check the Snapflow service above and this machine's internet access"
	ConnectionFixDisabled = "the machine page explains why Snapflow disabled it"
	ConnectionFixFailed   = "run `" + elevation.CommandPrefix + "snapflow doctor` and fix each failed check"

	UnknownWhileOffline = "unknown until the control plane check passes"

	QualificationWaiting    = "connected; the benchmark starts shortly"
	QualificationConnecting = "waiting for the machine's first connection"
	QualificationRunning    = "the benchmark is running"
	QualificationApproval   = "the benchmark passed; waiting for Snapflow to approve the machine"
	QualificationPassed     = "benchmarked and approved"
	QualificationBenchmark  = "the benchmark failed"
	QualificationDeferred   = "the benchmark was deferred"
	QualificationRenewal    = "the benchmark renewal was deferred"
	QualificationExpired    = "the passed benchmark expired, so the machine is no longer listed"
	QualificationRenewFix   = "keep the machine free of sandboxes for a while so Snapflow can renew the benchmark, or run it now on the Health page"
	QualificationFailed     = "the machine failed its readiness checks"
	QualificationRestricted = "Snapflow restricted this machine"
	QualificationRetired    = "the machine was decommissioned"
	QualificationStopped    = "the machine stopped responding"
	QualificationDoctorFix  = "run `" + elevation.CommandPrefix + "snapflow doctor` to see each failed requirement and its fix, then retry the benchmark on the Health page"
	QualificationTrustFix   = "the Trust page shows the restriction and when it ends"
	QualificationNoAction   = "nothing to do; approval usually follows a passed benchmark"

	benchmarkRetryPrefix   = "retrying automatically at "
	benchmarkExpiresPrefix = "the benchmark expires at "
	benchmarkTimeLayout    = "2006-01-02 15:04 MST"

	ListingNotYet        = "available once the machine is benchmarked and approved"
	ListingMissing       = "no listing yet"
	ListingPrivate       = "the machine is not listed, so nobody can rent it"
	ListingPaused        = "the machine is paused or withdrawn, so customers cannot rent it"
	ListingStaffPause    = "Snapflow paused the machine"
	ListingPending       = "the machine is listed; Snapflow is checking the machine and offers it to customers within a minute"
	ListingHeldBack      = "the machine is listed, but customers cannot rent it"
	ListingFix           = "set a price and list the machine"
	ListingStaffPauseFix = "contact support; only Snapflow can resume it"
	ListingResume        = "resume the machine"
	ListingTrustFix      = "the Trust page explains each reason"

	PayoutsNotSetUp = "no payout wallet is set up, so earnings cannot be paid out"
	PayoutsBlocked  = "the payout wallet cannot receive earnings"
	PayoutsFix      = "add a payout wallet"
	PayoutsReview   = "review the payout wallet"

	PayoutsUnregistered  = "the payout wallet is not registered on-chain yet; the machine registers it on its next settlement document"
	PayoutsRegistering   = "Snapflow's relayer is registering the payout wallet on-chain"
	PayoutsChangePending = "an approved payout wallet change waits out the payouts contract's change delay; payouts keep going to the current wallet until it takes effect"
	PayoutsAlarm         = "ALARM: a payout change to an address that is not the organization's payout wallet is scheduled on-chain"
	PayoutsCancelFix     = "cancel it from the current payout wallet before it takes effect, then re-enroll this machine to rotate its host key"

	ReleaseUpdateFailed = "the last update failed: "
	ReleaseReinstallFix = "rerun `" + elevation.CommandPrefix + "snapflow enroll`; it reinstalls the verified release and keeps the enrollment"
	ReleaseUpdateFix    = "the Software page shows the update history; the update timer retries in the next maintenance window"
)

const (
	nounStep        = "step"
	nounItem        = "item"
	pluralSuffix    = "s"
	singularSubject = 1
)

const blockedSubject = "Not earning"

func EarningBlocked(failed, waiting int) string {
	switch {
	case failed == 0:
		return fmt.Sprintf("%s yet: waiting on %s", blockedSubject, plural(waiting, nounStep))
	case waiting == 0:
		return fmt.Sprintf("%s: %s need%s attention", blockedSubject, plural(failed, nounItem), verbSuffix(failed))
	default:
		return fmt.Sprintf("%s: %s need%s attention, %s still in progress",
			blockedSubject, plural(failed, nounItem), verbSuffix(failed), plural(waiting, nounStep))
	}
}

func plural(count int, noun string) string {
	if count == singularSubject {
		return fmt.Sprintf("%d %s", count, noun)
	}
	return fmt.Sprintf("%d %s%s", count, noun, pluralSuffix)
}

func verbSuffix(count int) string {
	if count == singularSubject {
		return pluralSuffix
	}
	return ""
}

func ServiceState(unit, active, sub string) string {
	return fmt.Sprintf("%s is %s (%s)", unit, active, sub)
}

func ConnectionFix(apiURL string) string {
	return "check this machine's internet access, DNS and any proxy or firewall rule for " + apiURL
}

func FailedRequirements(names []string) string {
	return "failed required checks: " + strings.Join(names, ListSeparator)
}

func ListingOffered(tier string, reasons []string) string {
	summary := fmt.Sprintf("listed in the %s tier", tier)
	if len(reasons) == 0 {
		return summary
	}
	return fmt.Sprintf("%s; still missing for the next tier: %s", summary, strings.Join(reasons, ListSeparator))
}

func PayoutsRegistered(hostAddress string) string {
	return "the payout wallet is registered on-chain for host key " + hostAddress
}

func PayoutsPinned(payout, hostAddress string) string {
	return "payouts go to " + payout + ", pinned on this machine and registered on-chain for host key " + hostAddress
}

func PayoutsUnapproved(pinned, offered string) string {
	return fmt.Sprintf("payouts are paused: the organization's payout wallet is now %s, but this machine pins %s", offered, pinned)
}

func PayoutsAcceptFix(offered string) string {
	return "if you changed the payout wallet yourself, run `" + elevation.CommandPrefix + "snapflow payout accept " + offered +
		"`; otherwise leave it, and contact Snapflow, because earnings stay in the payouts contract"
}

func PayoutsContractUnapproved(pinnedChain int64, pinned string, offeredChain int64, offered string) string {
	return fmt.Sprintf("earnings checks are paused: Snapflow names payouts contract %s on chain %d, but this machine pins %s on chain %d",
		offered, offeredChain, pinned, pinnedChain)
}

func PayoutsContractAcceptFix(chainID int64, contract string) string {
	return fmt.Sprintf("if Snapflow announced this payouts contract, run `"+elevation.CommandPrefix+"snapflow payout contract %d %s`; "+
		"otherwise leave it, and contact Snapflow", chainID, contract)
}

func ReleaseSummary(version string) string {
	return version + DetailSeparator + ReleaseVerified
}

func WithReason(summary, reason string) string {
	if reason == "" {
		return summary
	}
	return summary + DetailSeparator + reason
}

func WithReasons(summary string, reasons []string) string {
	return WithReason(summary, strings.Join(reasons, ListSeparator))
}

func BenchmarkDeferred(lead, summary string, retryAt *time.Time) string {
	detail := WithReason(lead, summary)
	if retryAt == nil {
		return detail
	}
	return WithReason(detail, benchmarkRetryPrefix+retryAt.Local().Format(benchmarkTimeLayout))
}

func BenchmarkExpires(summary string, expiresAt *time.Time) string {
	if expiresAt == nil {
		return summary
	}
	return WithReason(summary, benchmarkExpiresPrefix+expiresAt.Local().Format(benchmarkTimeLayout))
}
