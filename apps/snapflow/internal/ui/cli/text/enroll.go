// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package text

import (
	"fmt"

	"github.com/snapflowio/common-go/pkg/elevation"
)

const (
	EnrollKeyStdin          = "standard input"
	EnrollKeyEmpty          = "no enrollment key found in"
	EnrollKeyFileNotRegular = "the enrollment key file is not a regular file"
	EnrollKeyFileShared     = "the enrollment key file is readable by other users; run `chmod 600` on it first"
	EnrollKeyFileHint       = "save the key from the dashboard's Add machine page in a file only you can read, " +
		"or pipe it in with --token-file -"
)

const (
	EnrollTitle = "Machine enrollment"

	PhaseInspection = "Inspecting this machine"
	PhasePreflight  = "Checking machine requirements"
	PhaseRelease    = "Installing the verified Snapflow release"
	PhaseEnrollment = "Enrolling this machine"
	PhaseService    = "Starting the Snapflow service; the first start downloads what workloads need, which can take a few minutes"

	NoteReleaseVerified = "already installed and verified"
	NoteAlreadyEnrolled = "already enrolled; no enrollment key needed"

	EnrolledTitle            = "This machine is enrolled and the Snapflow service is running"
	DevelopmentEnrolledTitle = "This machine is enrolled for development"
	FollowProgress           = "follow its progress on the dashboard page above: connected, benchmarking, awaiting approval, listed"
	CheckEarning             = "run `" + elevation.CommandPrefix + "snapflow status` any time to see what still stands between this machine and earnings"
	NextStepsTitle           = "Next steps"
	FailedFixPrefix          = "Fix the items above, then rerun"
	EnrollStopped            = "enrollment stopped"
)

const (
	AddMachineHint           = "create an enrollment key on the dashboard's Host mode \"Add machine\" page and rerun the install command it shows"
	KeyInvalidHint           = "the key may have expired or been revoked; " + AddMachineHint
	KeyUsedHint              = "a single-use key enrolls one machine; " + AddMachineHint
	HoldsVirtualMachinesHint = "to use container isolation instead, erase this machine with its workloads and keys: `" + elevation.CommandPrefix + "snapflow uninstall --purge`, then enroll it as a new machine"
	HostKeyInUseHint         = "this machine's host key belongs to another enrolled machine; erase its state with `" + elevation.CommandPrefix + "snapflow uninstall --purge`, then enroll again"
	HostKeySettlingHint      = "the machine can enroll again once its last rentals are settled, usually within the hour; the enrollment key was not used up, so run the same command again then"
	EnrollmentConflictHint   = "if another machine already uses this name, enroll with another --name, or decommission that machine in the dashboard and enroll again once it shows Decommissioned"
	ProofRejectedHint        = "correct what the message names, check that the system clock is correct, then rerun enroll"
	HardwareBannedHint       = "Snapflow staff banned hardware in this machine after an abuse or verification review; contact support if you think this is a mistake"
)

func SetUpPayouts(url string) string {
	return "add a payout wallet, if your organization has none, so earnings can be paid out: " + url
}

func PhaseStep(step, total int) string {
	return fmt.Sprintf("[%d/%d]", step, total)
}
