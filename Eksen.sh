#!/bin/sh
set -eu
CDPATH='' cd -P -- "$(dirname -- "$0")"

# Match FreeCAD's compiled modules to the Python shipped by the distribution.
if [ -z "${EKSEN_FREECAD_BIN:-}" ]; then
    for dir in /usr/lib/freecad/lib /usr/lib/freecad-python3/lib \
               /usr/lib64/freecad/lib /usr/lib64/freecad /usr/lib/freecad \
               /usr/local/lib/freecad/lib /opt/freecad/lib; do
        if [ -f "$dir/FreeCAD.so" ]; then
            export EKSEN_FREECAD_BIN="$dir"
            break
        fi
    done
fi
exec "${EKSEN_PYTHON:-/usr/bin/python3}" -B -s ./server.py "$@"
