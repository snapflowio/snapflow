// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package text

import "github.com/snapflowio/common-go/pkg/elevation"

type Help struct {
	Use     string
	Short   string
	Long    string
	Example string
}

func HelpRoot() Help {
	return Help{
		Use:   Binary,
		Short: "Run this machine as a Snapflow host",
		Long: `snapflow runs this ` + machineKind + ` machine as a Snapflow host: ` + hostRole + `

Add the machine on the dashboard's Host mode "Add machine" page, which shows
the install command with an enrollment key. Rates, listing, maintenance
windows, benchmarks, diagnostics, earnings and payouts are all managed in the
dashboard. Updates install automatically, or right away with "snapflow update".
Logs go to ` + logDestination + `.

Start with "` + elevation.CommandPrefix + `snapflow status": it lists what still stands between this
machine and ` + hostGoal + `, and the dashboard page or command that fixes each item.

` + elevationHelp + ` Every flag can
also be set with a SNAPFLOW_* environment variable.

Exit status: 0 success or ready, 1 failed or not ready, 2 usage or
configuration error, 77 ` + rootDescription + `.`,
	}
}

func HelpEnroll() Help {
	return Help{
		Use:   "enroll",
		Short: "Enroll this machine with a dashboard enrollment key and start the service",
		Long: `Enroll prepares this machine and links it to your organization:

  1. machine checks: ` + enrollChecks + `; each failure prints its fix
  2. the verified Snapflow release
  3. enrollment with the key from the dashboard's Add machine page, read
     from --token-file (a file only its owner can read, or - for standard
     input) or from SNAPFLOW_ENROLLMENT_TOKEN, never from the command line;
     the machine generates its identity key and its host key, which
     receives its earnings on chain and never leaves the machine
  4. the system service, started now and on every boot, with automatic updates

Enroll never prompts and is safe to rerun: an enrolled machine keeps its
identity and no key is needed. The dashboard then shows the machine's
progress: connected, benchmarking, awaiting approval and listed; run
"` + elevation.CommandPrefix + `snapflow status" to see what is still missing.`,
		Example: `  ` + elevation.CommandPrefix + `snapflow enroll --token-file -
  ` + elevation.CommandPrefix + `snapflow enroll --token-file /root/snapflow-enrollment-key --name rack-04
  ` + enrollmentPrefix + `snapflow enroll`,
	}
}

func HelpStatus() Help {
	return Help{
		Use:   "status",
		Short: "Show this machine's health and what still blocks it",
		Long: `Status reads this machine's enrollment, the local service, the installed
release and update state, payment holds and recent service errors without the
network, and adds the control plane's view when it can reach it.

It ends with a checklist: service, release, control-plane connection and
qualification, plus marketplace listing and payouts on machines other teams
can rent. Each item that blocks the machine names what is wrong and the command
or dashboard page that fixes it. Status exits non-zero when the machine itself is not ready.`,
		Example: `  ` + elevation.CommandPrefix + `snapflow status
  ` + elevation.CommandPrefix + `snapflow status --json | jq .registration`,
	}
}

func HelpDoctor() Help {
	return Help{
		Use:   "doctor",
		Short: "Check " + doctorScope + " readiness and explain each fix",
		Long: `Doctor runs every readiness check without changing the machine and prints a
fix for each one that fails. It exits non-zero when a required check fails.

` + doctorIsolationHelp + `

With --benchmark it also measures release verification, storage throughput
and API latency, and keeps the report for the benchmark check.`,
		Example: `  ` + elevation.CommandPrefix + `snapflow doctor
  ` + elevation.CommandPrefix + `snapflow doctor --json
  ` + elevation.CommandPrefix + `snapflow doctor --isolation
  ` + elevation.CommandPrefix + `snapflow doctor --benchmark --samples 20`,
	}
}

func HelpUninstall() Help {
	return Help{
		Use:   "uninstall",
		Short: "Stop the Snapflow service and optionally erase its state",
		Long: `Uninstall stops and disables the Snapflow service and update timer, ends
running sandboxes and removes the installed releases and the snapflow command.
The machine keeps its identity, so rerunning the install command brings it
back without a new key.

With --purge it also erases the machine's identity, keys and workloads; remove
the machine in the dashboard afterwards. Both forms are safe to rerun.`,
		Example: `  ` + elevation.CommandPrefix + `snapflow uninstall
  ` + elevation.CommandPrefix + `snapflow uninstall --purge`,
	}
}

func HelpUpdate() Help {
	return Help{
		Use:   "update",
		Short: "Install the newest verified release now",
		Long: `Update installs the newest verified release without waiting for the
maintenance window, and retries a release that failed on this machine before.
It waits up to 15 minutes for running jobs, then restarts the service. If the
new release does not start, it puts the previous one back.

You only need it to update early: the update timer runs it with --scheduled,
which updates only when Snapflow allows it.`,
		Example: `  ` + elevation.CommandPrefix + `snapflow update
  ` + elevation.CommandPrefix + `snapflow update --channel beta`,
	}
}

func HelpRelease() Help {
	return Help{Use: "release", Short: "Manage the verified Snapflow releases on this machine"}
}

func HelpReleaseVerify() Help {
	return Help{Use: "verify", Short: "Cryptographically verify the active Snapflow release"}
}

func HelpReleaseInstall() Help {
	return Help{Use: "install", Short: "Install and atomically activate the profile's Snapflow release"}
}

func HelpReleaseReset() Help {
	return Help{Use: "reset", Short: "Remove only the isolated local-development Snapflow release state"}
}
