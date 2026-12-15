#!/bin/sh
set -eu
umask 077
cd "$HOME/.local/letsum-crawl-meter"
if [ -e DISABLED ]; then echo "crawl meter disabled"; exit 0; fi
if /usr/bin/python3 -I -B "$PWD/meter.py" --running; then
  exec /usr/bin/python3 -I -B "$PWD/meter.py" --status
fi
/usr/bin/nohup /usr/bin/setsid /usr/bin/python3 -I -B "$PWD/meter.py" --run </dev/null >launcher.log 2>&1 &
sleep 4
/usr/bin/python3 -I -B "$PWD/meter.py" --running
/usr/bin/python3 -I -B "$PWD/meter.py" --status
