// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package text

const (
	ServiceStartCommand  = "sudo systemctl enable --now snapflow"
	ServiceEnableCommand = "sudo systemctl enable snapflow"
	ServiceLogsCommand   = "journalctl -u snapflow -e"

	Elevating = "This command needs root; asking sudo to run it..."

	machineKind       = "Linux"
	logDestination    = "journald\n(journalctl -u snapflow)"
	rootDescription   = "needs root"
	elevationHint     = "rerun it with sudo: sudo "
	elevationHelp     = "Commands that need root ask for sudo when run in a terminal."
	isolationFlagNote = "; Snapflow must be stopped"
	enrollmentPrefix  = "sudo --preserve-env=SNAPFLOW_ENROLLMENT_TOKEN "

	hostRole     = "it hosts isolated microVM\nworkloads and earns USDC for them."
	hostGoal     = "earnings"
	doctorScope  = "KVM, GPU, disk and network"
	enrollChecks = `KVM, nftables, IPv4 forwarding, filesystem tools,
     cgroup v2, systemd, disk space, Landlock, KSM and, with an NVIDIA GPU,
     the IOMMU and the vfio-pci driver`
	doctorIsolationHelp = `With --isolation it also builds two throwaway workload networks with stand-in
guests and proves every network boundary holds. Stop Snapflow first: the probe
refuses to run while workloads exist, and Snapflow restores its host rules on
start.`

	GPURentConfirm = `Snapflow hands each rented GPU to a customer's virtual machine, so programs on
this computer cannot use it. This starts when you restart the computer. A screen
plugged into the GPU goes dark then; plug it into the mainboard if the CPU has
built-in graphics. To get the GPU back, run snapflow gpu off and restart.
The computer must not be in a data center, because NVIDIA does not allow GeForce
cards there. Rent out this computer's GPUs?`
)
