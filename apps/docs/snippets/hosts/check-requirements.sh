uname -m
uname -r
ls -l /dev/kvm
if [ "$(uname -m)" = x86_64 ]; then grep -cwE 'vmx|svm' /proc/cpuinfo; fi
cat /sys/kernel/security/lsm
cat /sys/fs/cgroup/cgroup.controllers
ps -p 1 -o comm=
timedatectl show -p NTPSynchronized
df -h /var/lib
