// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package text

const (
	ServiceStartCommand  = "Start-Service Snapflow"
	ServiceEnableCommand = "Set-Service Snapflow -StartupType Automatic"
	ServiceLogsCommand   = "Get-WinEvent -ProviderName Snapflow -MaxEvents 50"

	machineKind       = "Windows"
	logDestination    = "the Windows event log\n(" + ServiceLogsCommand + ")"
	rootDescription   = "needs administrator rights"
	elevationHint     = "open a terminal with Run as administrator and run: "
	elevationHelp     = "Commands that need administrator rights must run in an elevated terminal."
	isolationFlagNote = "; run it from an elevated terminal"
	enrollmentPrefix  = ""

	hostRole     = "it runs workloads in\nisolated Hyper-V microVMs. It earns USDC from other teams' workloads after it\npasses the isolation check."
	hostGoal     = "running workloads"
	doctorScope  = "Hyper-V, GPU, disk and network"
	enrollChecks = `Hyper-V and the Host Compute Service, the
     Snapflow network process, disk space and, with an NVIDIA GPU, the Windows
     update, the driver and whether Windows can share the GPU`
	doctorIsolationHelp = `With --isolation it also starts a throwaway network process with two stand-in
guests and proves every network boundary holds: internet reachable, machine
addresses, gateway and other workloads blocked, environment peers reachable
only while they share an environment, and spoofed addresses dropped. It runs
beside a running Snapflow service and needs an elevated terminal.`

	GPURentConfirm = `Customers' programs will use the GPU through your NVIDIA driver. They run in
their own virtual machine and cannot see your files or screen, but a flaw in the
driver or in Windows could let a program reach this computer. Keep Windows and
the NVIDIA driver up to date.
The computer must not be in a data center, because NVIDIA does not allow GeForce
cards there. Rent out this computer's GPUs?`
)
