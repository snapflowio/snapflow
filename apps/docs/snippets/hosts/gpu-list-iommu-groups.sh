cat /proc/cmdline
sudo dmesg | grep -i -e DMAR -e IOMMU
ls /sys/kernel/iommu_groups
