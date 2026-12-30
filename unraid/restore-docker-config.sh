#!/bin/bash
# Restores the registry login saved on the flash drive so Unraid can pull the
# private TechDoc image after a reboot.
#
# Setup (one time, in the Unraid web Terminal):
#   docker login registry.gitlab.com -u <deploy-token-username> -p <deploy-token>
#   cp /root/.docker/config.json /boot/config/docker-config.json
#
# Then create a User Script with this content, scheduled "At Startup of Array".

set -e

if [ -f /boot/config/docker-config.json ]; then
  mkdir -p /root/.docker
  cp /boot/config/docker-config.json /root/.docker/config.json
  chmod 600 /root/.docker/config.json
fi
