#!/usr/bin/env bash
set -o errexit

python -m pip install -r Task1/requirements.txt
python Task1/manage.py collectstatic --noinput
python Task1/manage.py migrate