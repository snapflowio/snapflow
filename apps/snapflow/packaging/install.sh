#!/bin/sh
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0


set -eu

init_settings() {
	DEFAULT_BASE_URL="https://github.com/snapflowio/snapflow/releases"
	BASE_URL="${SNAPFLOW_INSTALL_BASE_URL:-$DEFAULT_BASE_URL}"
	DEFAULT_RELEASES_API_URL="https://api.github.com/repos/snapflowio/snapflow/releases?per_page=30"
	RELEASES_API_URL="${SNAPFLOW_INSTALL_RELEASES_API_URL:-$DEFAULT_RELEASES_API_URL}"
	BIN_DIRECTORY="/usr/local/bin"
	INSTALL_PATH="$BIN_DIRECTORY/snapflow"
	STAGING_PATH="$BIN_DIRECTORY/.snapflow.install"
	MANAGED_RELEASES="/opt/snapflow/"
	KVM_DEVICE="${SNAPFLOW_INSTALL_KVM_DEVICE:-/dev/kvm}"
	SYSTEMD_DIRECTORY="${SNAPFLOW_INSTALL_SYSTEMD_DIRECTORY:-/run/systemd/system}"
	CPUINFO_PATH="/proc/cpuinfo"
	LSM_PATH="/sys/kernel/security/lsm"
	PCI_DEVICES="/sys/bus/pci/devices"
	IOMMU_GROUPS="/sys/kernel/iommu_groups"
	NVIDIA_VENDOR="0x10de"
	DISPLAY_CLASS_PREFIX="0x03"
	DATA_DIRECTORY="/var/lib/snapflow"
	MINIMUM_KERNEL_MAJOR=6
	MINIMUM_KERNEL_MINOR=8
	MINIMUM_FREE_GIB=10
	KIB_PER_GIB=1048576
	ADD_MACHINE_URL="https://snapflow.io/dashboard/machines/add"
	SIGNER_IDENTITY='^https://github\.com/snapflowio/snapflow/\.github/workflows/release\.yml@refs/heads/main$'
	SIGNER_ISSUER="https://token.actions.githubusercontent.com"
	TERMINAL_DEVICE="/dev/tty"
	TOKEN_ENVIRONMENT="SNAPFLOW_ENROLLMENT_TOKEN"
	TAGLINE_LEAD="Your idle machines,"
	TAGLINE_REST="earning in USDC."
	DOCS_ADDRESS="snapflow.io/docs"
	SCENE_COLUMNS=78
	LOGO_COLUMNS=46
	EXIT_USAGE=2
	EXIT_UNSUPPORTED=3
	EXIT_VERIFY=65
	EXIT_DOWNLOAD=69
	EXIT_PERMISSION=77
	CONNECT_TIMEOUT_SECONDS=20
	STALLED_BYTES_PER_SECOND=1024
	STALLED_SECONDS=60
	DOWNLOAD_RETRIES=5

	version="${SNAPFLOW_VERSION:-}"
	channel="${SNAPFLOW_CHANNEL:-stable}"
	token="${SNAPFLOW_ENROLLMENT_TOKEN:-}"
	dry_run=0
	cli_only=0
	accept_containers=0
	container_isolation=0
	sudo_command=""
	work_directory=""
	if [ "$BASE_URL" = "$DEFAULT_BASE_URL" ] && [ "$RELEASES_API_URL" = "$DEFAULT_RELEASES_API_URL" ]; then
		curl_protocols="=https"
	else
		curl_protocols="=http,https"
	fi
}

init_style() {
	if [ -t 1 ] && [ -z "${NO_COLOR:-}" ] && [ "${TERM:-dumb}" != dumb ]; then
		style_enabled=1
		style_brand=$(printf '\033[1;38;2;139;92;246m')
		style_ok=$(printf '\033[38;2;139;231;170m')
		style_error=$(printf '\033[1;38;2;255;99;92m')
		style_muted=$(printf '\033[2m')
		style_bold=$(printf '\033[1m')
		style_logo=$(printf '\033[38;2;155;93;229m')
		style_reset=$(printf '\033[0m')
	else
		style_enabled=0
		style_brand=""
		style_ok=""
		style_error=""
		style_muted=""
		style_bold=""
		style_logo=""
		style_reset=""
	fi
}

say() {
	printf '%s\n' "$*"
}

step() {
	printf '%s✓%s %s\n' "$style_ok" "$style_reset" "$*"
}

note() {
	printf '%s· %s%s\n' "$style_muted" "$*" "$style_reset"
}

fail() {
	exit_code=$1
	shift
	printf '%s✗ %s%s\n' "$style_error" "$1" "$style_reset" >&2
	shift
	for hint in "$@"; do
		printf '  %s→ %s%s\n' "$style_muted" "$hint" "$style_reset" >&2
	done
	exit "$exit_code"
}

measure_terminal() {
	{ size=$(stty size <&3 2>/dev/null) || size=""; } 3>&1
	columns=${size#* }
	case "$columns" in
	"" | *[!0-9]*) columns=0 ;;
	esac
}

scene_palette() {
	case "${COLORTERM:-}" in
	truecolor | 24bit) say "2;10;10;10 2;22;10;51 2;54;25;107 2;155;93;229 2;199;165;244 2;240;237;230" ;;
	*) say "5;232 5;234 5;54 5;98 5;183 5;255" ;;
	esac
}

draw_scene() {
	awk -v palette="$(scene_palette)" '
		BEGIN { split(palette, colors, " ") }
		NR % 2 { upper = $0; next }
		{
			line = " "
			previous = ""
			for (column = 1; column <= length($0); column++) {
				pair = substr(upper, column, 1) substr($0, column, 1)
				if (pair != previous) {
					line = line "\033[38;" colors[substr(pair, 1, 1) + 1] ";48;" colors[substr(pair, 2, 1) + 1] "m"
					previous = pair
				}
				line = line "▀"
			}
			print line "\033[0m"
		}
	' <<'SCENE'
0000000000000000000000000000000055555550055500000000000000000000000000000000
0000000000000000000000000000000055555550055500000000000000000000000000000000
0000000000000000000000000000000055555550055500000000000000000000000000000000
0000000000000000000000000000000000000000055500000000000000000000000000000000
0010000000000000000010101010100000000000055500101010101010000000000000000000
0100000000000000000001000101010055500100055500010101010000000000000000000000
1010100000000000001010101011110055500110055500111011101010100000000000000010
0001000100000000000101010101010055500000000000110101010100010000000000010001
1010101010001010101011111111210055500000000000212111111111101010101010101010
0100010001000001010101011111120055500555555500111111110101010100010001000100
1010101010101010101111111121210055500555555500112121111111111010101010101010
0001000100010001000101111112100055500555555500010001011101010001000100010001
1010101010101010101010101121100000000000000000101010101111101010101010101010
0000000000000000000000000000000000000001122333110100000000000000000000000000
1010000000101010000000000010000000000011112134542121100000000010101000000010
0000000000000000000000000000000000000101011323332211110100000000000000000000
1000000010101000000010101000000011111111233333333321111111101000000010101010
0000000000000000000000000000010111111233333434332211111111010000000000000000
0010101000000000101010101111112121333343444443332121112111101010001010100000
0000000000010101011101111112132322233334343323211111111101010101010100000000
1010101011111111211121213343333333434343323233312121211111111111111010101010
1101010111111211111123333333343444443323232323221212111111111111110101010101
1111112121212121223232323233444444434343434332222221212121212121111111111111
1111111211121123232222232333333334343444333323232322211212121111111111111101
2121212121213333323333334332333344444343434344434332323232212121212121212111
1212121112222223233434333323333333333333343434333333333323221212121212111111
SCENE
}

print_scene() {
	product="snapflow installer"
	release="$channel channel"
	say ""
	draw_scene
	say ""
	details_column=$((SCENE_COLUMNS - ${#product} - ${#release} - 4))
	printf '  %s%s%s %s%s\033[%sG%s · %s%s\n' "$style_bold" "$TAGLINE_LEAD" "$style_reset" \
		"$style_muted" "$TAGLINE_REST" "$details_column" "$product" "$release" "$style_reset"
}

print_logo() {
	say ""
	say "  ${style_logo}▀▀▀ █${style_reset}   ${style_bold}Snapflow${style_reset} ${style_muted}installer · $channel channel${style_reset}"
	say "  ${style_logo}█   ▀${style_reset}   ${style_muted}$TAGLINE_LEAD $TAGLINE_REST${style_reset}"
	say "  ${style_logo}▀ ▀▀▀${style_reset}   ${style_logo}$DOCS_ADDRESS${style_reset}"
}

print_banner() {
	columns=0
	[ "$style_enabled" -eq 0 ] || measure_terminal
	if [ "$columns" -ge "$SCENE_COLUMNS" ] && command -v awk >/dev/null 2>&1; then
		print_scene
	elif [ "$columns" -ge "$LOGO_COLUMNS" ]; then
		print_logo
	else
		say "${style_brand}◆ snapflow${style_reset} installer ${style_muted}· $channel channel${style_reset}"
	fi
}

usage() {
	cat <<'USAGE'
Install Snapflow and enroll this machine.

Usage: SNAPFLOW_ENROLLMENT_TOKEN=KEY install.sh [--version X.Y.Z] [--channel stable|beta] [--cli-only] [--dry-run]
                  [--accept-container-isolation]

  SNAPFLOW_ENROLLMENT_TOKEN  enrollment key from the dashboard's Add machine page;
                    it is read from the environment so it never shows in the process list
  --version X.Y.Z   install this release instead of the latest stable one (SNAPFLOW_VERSION)
  --channel NAME    release channel: stable or beta (SNAPFLOW_CHANNEL)
  --cli-only        install only the verified snapflow command, for example on an edge host
  --accept-container-isolation
                    on an x86_64 server without nested virtualization, run workloads in gVisor containers
                    instead of virtual machines; containers of different customers share the
                    server and the isolation between them is weaker
  --dry-run         download and verify, then print every change instead of making it
  --help            show this help

With a key, the installer enrolls the machine and starts the Snapflow service
without prompting, except on a server without nested virtualization, where it asks
before it turns on container isolation. Rerunning it on an enrolled machine keeps
its enrollment.
USAGE
}

parse_arguments() {
	while [ $# -gt 0 ]; do
		case "$1" in
		--version)
			[ $# -ge 2 ] || fail "$EXIT_USAGE" "--version needs a value" "for example: --version 1.4.0"
			version=$2
			shift 2
			;;
		--version=*)
			version=${1#--version=}
			shift
			;;
		--channel)
			[ $# -ge 2 ] || fail "$EXIT_USAGE" "--channel needs a value" "use stable or beta"
			channel=$2
			shift 2
			;;
		--channel=*)
			channel=${1#--channel=}
			shift
			;;
		--cli-only)
			cli_only=1
			shift
			;;
		--accept-container-isolation)
			accept_containers=1
			shift
			;;
		--dry-run)
			dry_run=1
			shift
			;;
		--help | -h)
			usage
			exit 0
			;;
		-*)
			fail "$EXIT_USAGE" "unknown option: $1" "run with --help to see the options"
			;;
		*)
			fail "$EXIT_USAGE" "the enrollment key is not accepted as an argument" \
				"pass it as $TOKEN_ENVIRONMENT, as the install command on the dashboard's Add machine page does"
			;;
		esac
	done
	case "$channel" in
	stable | beta) ;;
	*) fail "$EXIT_USAGE" "unknown channel: $channel" "use stable or beta" ;;
	esac
	if [ -n "$version" ]; then
		version=${version#v}
		is_version "$version" || fail "$EXIT_USAGE" "invalid version: $version" "use a release version such as 1.4.0"
	fi
}

is_version() {
	printf '%s\n' "$1" | grep -Eq '^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$'
}

run() {
	if [ "$dry_run" -eq 1 ]; then
		say "+ ${sudo_command:+$sudo_command }$*"
		return 0
	fi
	${sudo_command:+"$sudo_command"} "$@"
}

check_platform() {
	kernel=$(uname -s)
	[ "$kernel" = "Linux" ] || fail "$EXIT_UNSUPPORTED" "Snapflow machines need Linux, not $kernel" \
		"run this installer on a Linux machine with KVM"
	machine="${SNAPFLOW_INSTALL_ARCH:-$(uname -m)}"
	case "$machine" in
	x86_64 | amd64) architecture="amd64" ;;
	aarch64 | arm64) architecture="arm64" ;;
	*) fail "$EXIT_UNSUPPORTED" "unsupported CPU architecture: $machine" "Snapflow supports amd64 (x86_64) and arm64 (aarch64)" ;;
	esac
	step "Linux on $machine"
}

check_kernel() {
	release=$(uname -r)
	major=$(printf '%s\n' "$release" | cut -d. -f1)
	minor=$(printf '%s\n' "$release" | cut -d. -f2 | sed 's/[^0-9].*//')
	if [ "${major:-0}" -lt "$MINIMUM_KERNEL_MAJOR" ] ||
		{ [ "$major" -eq "$MINIMUM_KERNEL_MAJOR" ] && [ "${minor:-0}" -lt "$MINIMUM_KERNEL_MINOR" ]; }; then
		fail "$EXIT_UNSUPPORTED" "Linux $release is too old; Snapflow needs Linux $MINIMUM_KERNEL_MAJOR.$MINIMUM_KERNEL_MINOR or newer" \
			"upgrade the kernel (Ubuntu 24.04 ships 6.8), reboot, and rerun the installer"
	fi
	step "Kernel $release"
}

check_landlock() {
	if [ -r "$LSM_PATH" ] && ! tr ',' '\n' <"$LSM_PATH" | grep -qx landlock; then
		fail "$EXIT_UNSUPPORTED" "Landlock is built into Linux $release but not enabled (active: $(cat "$LSM_PATH"))" \
			"add landlock to the lsm= kernel parameter, keeping the active list: lsm=landlock,$(cat "$LSM_PATH")" \
			"set it in GRUB_CMDLINE_LINUX_DEFAULT in /etc/default/grub, run sudo update-grub, reboot, and rerun the installer"
	fi
}

cpu_flags() {
	grep -m 1 '^flags' "$CPUINFO_PATH" 2>/dev/null || true
}

check_kvm() {
	if [ -e "$KVM_DEVICE" ]; then
		step "KVM is available at $KVM_DEVICE"
		[ "$accept_containers" -eq 0 ] || note "this machine can run virtual machines, so container isolation stays off"
		return
	fi
	if [ "$architecture" = arm64 ]; then
		fail "$EXIT_UNSUPPORTED" "KVM is not available: $KVM_DEVICE is missing" \
			"use a physical arm64 computer, or ask the provider for a server with nested virtualization" \
			"container isolation, which needs no KVM, works only on x86_64 servers"
	fi
	flags=$(cpu_flags)
	if printf '%s\n' "$flags" | grep -qwE 'vmx|svm'; then
		fail "$EXIT_UNSUPPORTED" "KVM is not loaded: $KVM_DEVICE is missing, although the CPU supports virtualization" \
			"load the module: sudo modprobe kvm_intel  (or kvm_amd on AMD)" \
			"load it on every boot: echo kvm_intel | sudo tee /etc/modules-load.d/kvm.conf  (or kvm_amd)" \
			"then rerun the installer"
	elif printf '%s\n' "$flags" | grep -qw hypervisor; then
		offer_container_isolation
		return
	elif [ -n "$flags" ]; then
		fail "$EXIT_UNSUPPORTED" "hardware virtualization is off: $KVM_DEVICE is missing and the CPU reports no vmx or svm flag" \
			"enable Intel VT-x or AMD-V (SVM) in the BIOS/UEFI settings and reboot" \
			"then rerun the installer"
	fi
	fail "$EXIT_UNSUPPORTED" "KVM is not available: $KVM_DEVICE is missing" \
		"enable hardware virtualization in the firmware and load the kvm module" \
		"on a cloud VM, choose an instance type with nested virtualization"
}

offer_container_isolation() {
	say ""
	say "${style_bold}This is a virtual machine without nested virtualization.${style_reset}"
	say "Snapflow can only run containers here:"
	say "  - Every app runs in containers that gVisor isolates. This is weaker than a virtual machine for each app."
	say "  - Apps of different customers share this server. A flaw in gVisor could let one of them reach the others or this server."
	say "  - Only customers who allow container isolation can use this server."
	say "  - Use a server that holds nothing else you need to protect."
	note "for full isolation, ask the provider for nested virtualization, or use a physical computer or a dedicated server"
	note "on your own Proxmox, VMware, VirtualBox or Hyper-V, turn on nested virtualization for this VM instead"
	say ""
	if [ "$accept_containers" -eq 0 ] && [ "$dry_run" -eq 0 ]; then
		confirm_container_isolation
	fi
	container_isolation=1
	if [ "$accept_containers" -eq 0 ]; then
		note "the installer asks you to accept this before it installs anything"
	else
		step "Container isolation accepted"
	fi
}

confirm_container_isolation() {
	if ! (: <"$TERMINAL_DEVICE") 2>/dev/null; then
		fail "$EXIT_UNSUPPORTED" "Snapflow can only run containers here, and that needs your consent" \
			"rerun the installer with --accept-container-isolation to accept it"
	fi
	printf 'Use this server with container isolation only? Type yes to accept: ' >"$TERMINAL_DEVICE"
	answer=""
	read -r answer <"$TERMINAL_DEVICE" || answer=""
	case "$answer" in
	[Yy] | [Yy][Ee][Ss]) accept_containers=1 ;;
	*) fail "$EXIT_UNSUPPORTED" "container isolation was not accepted, so nothing was installed" \
		"rerun the installer when the server has nested virtualization, or to accept container isolation" ;;
	esac
}

check_disk() {
	target=$DATA_DIRECTORY
	while [ ! -d "$target" ]; do
		target=$(dirname "$target")
	done
	available_kib=$(df -Pk "$target" | awk 'NR == 2 { print $4 }')
	mount_point=$(df -Pk "$target" | awk 'NR == 2 { print $6 }')
	available_gib=$((available_kib / KIB_PER_GIB))
	if [ "$available_gib" -lt "$MINIMUM_FREE_GIB" ]; then
		fail "$EXIT_UNSUPPORTED" "only $available_gib GiB free on $mount_point, which holds $DATA_DIRECTORY; Snapflow needs at least $MINIMUM_FREE_GIB GiB" \
			"free space on $mount_point, or mount a larger disk at $DATA_DIRECTORY" \
			"XFS with reflink=1 or Btrfs there makes sandbox starts faster"
	fi
	step "$available_gib GiB free on $mount_point for $DATA_DIRECTORY"
}

nvidia_gpu() {
	for device in "$PCI_DEVICES"/*; do
		if [ ! -r "$device/vendor" ] || [ ! -r "$device/class" ]; then
			continue
		fi
		if [ "$(cat "$device/vendor")" = "$NVIDIA_VENDOR" ]; then
			case "$(cat "$device/class")" in
			"$DISPLAY_CLASS_PREFIX"*)
				basename "$device"
				return 0
				;;
			esac
		fi
	done
	return 1
}

check_gpu() {
	gpu=$(nvidia_gpu) || return 0
	if [ -z "$(ls -A "$IOMMU_GROUPS" 2>/dev/null)" ]; then
		fail "$EXIT_UNSUPPORTED" "the NVIDIA GPU at $gpu needs the IOMMU, which is off" \
			"enable VT-d (Intel) or AMD-Vi / IOMMU (AMD) in the BIOS/UEFI settings" \
			"boot with intel_iommu=on iommu=pt  (or amd_iommu=on iommu=pt): add it to GRUB_CMDLINE_LINUX_DEFAULT in /etc/default/grub, run sudo update-grub, reboot" \
			"then rerun the installer; enrollment checks the GPU's passthrough drivers next"
	fi
	step "NVIDIA GPU at $gpu with the IOMMU on"
}

check_systemd() {
	[ -d "$SYSTEMD_DIRECTORY" ] || fail "$EXIT_UNSUPPORTED" "systemd is not running" \
		"Snapflow runs as a systemd service; use a distribution booted with systemd"
	step "systemd is running"
}

check_tools() {
	command -v curl >/dev/null 2>&1 || fail "$EXIT_UNSUPPORTED" "curl is required" "install curl and rerun the installer"
	command -v tar >/dev/null 2>&1 || fail "$EXIT_UNSUPPORTED" "tar is required" "install tar and rerun the installer"
	if command -v sha256sum >/dev/null 2>&1; then
		hash_command="sha256sum"
	elif command -v shasum >/dev/null 2>&1; then
		hash_command="shasum -a 256"
	else
		fail "$EXIT_UNSUPPORTED" "sha256sum or shasum is required" "install coreutils and rerun the installer"
	fi
}

select_privilege() {
	if [ "$(id -u)" -eq 0 ]; then
		sudo_command=""
	elif command -v sudo >/dev/null 2>&1; then
		sudo_command="sudo"
	elif [ "$dry_run" -eq 1 ]; then
		sudo_command="sudo"
	else
		fail "$EXIT_PERMISSION" "installing Snapflow needs root" "rerun as root, or install sudo"
	fi
}

request() {
	curl --proto "$curl_protocols" --tlsv1.2 -fsSL --connect-timeout "$CONNECT_TIMEOUT_SECONDS" \
		--speed-limit "$STALLED_BYTES_PER_SECOND" --speed-time "$STALLED_SECONDS" \
		--retry "$DOWNLOAD_RETRIES" --retry-connrefused "$@"
}

fetch() {
	request -o "$2" "$1"
}

resolve_version() {
	if [ -n "$version" ]; then
		return
	fi
	if [ "$channel" = beta ]; then
		resolve_beta_version
		return
	fi
	latest=$(request -I -o /dev/null -w '%{url_effective}' "$BASE_URL/latest") ||
		fail "$EXIT_DOWNLOAD" "cannot find the latest Snapflow release at $BASE_URL/latest" \
			"check the network connection, or pass --version X.Y.Z"
	version=${latest##*/}
	version=${version#v}
	is_version "$version" || fail "$EXIT_DOWNLOAD" "no stable Snapflow release is published yet" \
		"pass --version X.Y.Z to install a beta release"
}

cleanup() {
	if [ -n "$work_directory" ]; then
		rm -rf -- "$work_directory"
	fi
}

download_release() {
	archive="snapflow-$version-linux-$architecture.tar.gz"
	release_url="$BASE_URL/download/v$version"
	work_directory=$(mktemp -d)
	trap cleanup EXIT
	trap 'exit 130' INT
	trap 'exit 143' TERM
	fetch "$release_url/$archive" "$work_directory/$archive" ||
		fail "$EXIT_DOWNLOAD" "cannot download $release_url/$archive" "check that Snapflow $version exists for $architecture"
	fetch "$release_url/SHA256SUMS" "$work_directory/SHA256SUMS" ||
		fail "$EXIT_DOWNLOAD" "cannot download $release_url/SHA256SUMS"
	step "Downloaded Snapflow $version for $architecture"
}

resolve_beta_version() {
	releases=$(request \
		-H "Accept: application/vnd.github+json" "$RELEASES_API_URL") ||
		fail "$EXIT_DOWNLOAD" "cannot list the Snapflow releases at $RELEASES_API_URL" \
			"check the network connection, or pass --version X.Y.Z"
	version=$(printf '%s\n' "$releases" | tr ',' '\n' |
		sed -n 's/.*"tag_name": *"v\([0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*\)".*/\1/p' |
		sort -t. -k1,1n -k2,2n -k3,3n | tail -n 1)
	is_version "$version" || fail "$EXIT_DOWNLOAD" "no Snapflow release is published yet"
}

verify_release() {
	if command -v cosign >/dev/null 2>&1; then
		fetch "$release_url/SHA256SUMS.sigstore.json" "$work_directory/SHA256SUMS.sigstore.json" ||
			fail "$EXIT_DOWNLOAD" "cannot download $release_url/SHA256SUMS.sigstore.json"
		cosign verify-blob \
			--bundle "$work_directory/SHA256SUMS.sigstore.json" \
			--certificate-identity-regexp "$SIGNER_IDENTITY" \
			--certificate-oidc-issuer "$SIGNER_ISSUER" \
			"$work_directory/SHA256SUMS" >/dev/null 2>&1 ||
			fail "$EXIT_VERIFY" "the SHA256SUMS signature does not verify" "do not install this download; report it at https://github.com/snapflowio/snapflow/security"
		step "Signature verified with cosign"
	else
		note "cosign not found; skipped the signature check (checksums are still verified)"
	fi
	expected=$(awk -v name="$archive" '$2 == name || $2 == "*" name { print $1; exit }' "$work_directory/SHA256SUMS")
	[ -n "$expected" ] || fail "$EXIT_VERIFY" "SHA256SUMS does not list $archive"
	actual=$($hash_command "$work_directory/$archive" | awk '{ print $1 }')
	[ "$actual" = "$expected" ] || fail "$EXIT_VERIFY" "checksum mismatch for $archive" \
		"expected $expected" "received $actual" "do not install this download; try again later"
	step "Checksum verified"
	tar -xzf "$work_directory/$archive" -C "$work_directory" snapflow ||
		fail "$EXIT_VERIFY" "$archive does not contain the snapflow binary"
	[ -f "$work_directory/snapflow" ] || fail "$EXIT_VERIFY" "$archive does not contain the snapflow binary"
}

install_binary() {
	run mkdir -p "$BIN_DIRECTORY"
	run install -m 0755 -o 0 -g 0 "$work_directory/snapflow" "$STAGING_PATH"
	run mv -f "$STAGING_PATH" "$INSTALL_PATH"
	[ "$dry_run" -eq 1 ] || step "Installed $INSTALL_PATH"
}

installed_version() {
	[ -x "$INSTALL_PATH" ] || return 1
	current=$("$INSTALL_PATH" --version 2>/dev/null | awk '{ print $NF }') || return 1
	printf '%s\n' "${current#v}"
}

managed_by_service() {
	case "$(readlink "$INSTALL_PATH" 2>/dev/null)" in
	"$MANAGED_RELEASES"*) [ -x "$INSTALL_PATH" ] ;;
	*) return 1 ;;
	esac
}

install_release() {
	present=$(installed_version || true)
	if [ "$present" = "$version" ]; then
		step "Snapflow $version is already installed at $INSTALL_PATH"
		return
	fi
	if [ -n "$present" ] && managed_by_service; then
		step "Kept Snapflow $present, the release this machine's service runs"
		note "the service updates itself; run ${sudo_command:+$sudo_command }snapflow update to install the newest release now"
		version=$present
		return
	fi
	download_release
	verify_release
	install_binary
}

section() {
	say ""
	say "${style_brand}$*${style_reset}"
}

enroll_machine() {
	isolation_flag=""
	[ "$container_isolation" -eq 0 ] || isolation_flag="--accept-container-isolation"
	say ""
	if [ "$dry_run" -eq 1 ]; then
		say "Dry run: nothing was changed."
	else
		say "${style_brand}◆ snapflow${style_reset} $version is installed at $INSTALL_PATH."
	fi
	if [ -z "$token" ]; then
		channel_flag=""
		[ "$channel" = "stable" ] || channel_flag=" --channel $channel"
		say "Next: sudo snapflow enroll --token-file -$channel_flag${isolation_flag:+ $isolation_flag}, then paste the key"
		note "create the key on the dashboard's Add machine page: $ADD_MACHINE_URL"
		note "already enrolled? sudo snapflow enroll$channel_flag${isolation_flag:+ $isolation_flag} needs no key and keeps the enrollment"
		return
	fi
	say ""
	preserve_token=""
	[ -z "$sudo_command" ] || preserve_token="--preserve-env=$TOKEN_ENVIRONMENT"
	if [ "$dry_run" -eq 1 ]; then
		say "+ $TOKEN_ENVIRONMENT=<redacted> ${sudo_command:+$sudo_command $preserve_token }$INSTALL_PATH enroll --channel $channel${isolation_flag:+ $isolation_flag}"
		return
	fi
	SNAPFLOW_ENROLLMENT_TOKEN=$token
	export SNAPFLOW_ENROLLMENT_TOKEN
	${sudo_command:+"$sudo_command"} ${preserve_token:+"$preserve_token"} "$INSTALL_PATH" enroll --channel "$channel" ${isolation_flag:+"$isolation_flag"} </dev/null
}

main() {
	init_settings
	init_style
	parse_arguments "$@"
	print_banner
	section "Checking this machine"
	check_platform
	check_systemd
	check_tools
	if [ "$cli_only" -eq 0 ]; then
		check_kernel
		check_kvm
		check_disk
		if [ "$container_isolation" -eq 0 ]; then
			check_landlock
			check_gpu
		fi
	fi
	select_privilege
	section "Installing the snapflow command"
	resolve_version
	install_release
	if [ "$cli_only" -eq 0 ]; then
		enroll_machine
	fi
}

main "$@"
