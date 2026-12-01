#!/bin/sh

default()
{
  PATH=/usr/bin:/usr/sbin:${PATH}
  export PATH

  SCRIPT=`basename $0`
  SCRIPT_DIR=`dirname $0`
  SCRIPT_DIR=`cd $SCRIPT_DIR; pwd`

  LOCALES_DIR=$PWD/src/locales
  # Scan UI copy and doc URL catalogs only. Skip notificationMessages.ts — those
  # ids are resolved dynamically from API notification codes, not referenced as
  # messages.notification_* in source.
  MSG_FILES="$LOCALES_DIR/messages.ts $LOCALES_DIR/docMessages.ts"

  SRC_DIR=$PWD/src
  TMP_DIR="/tmp/$SCRIPT.$$"
}

usage()
{
cat <<- EEOOFF

    This script will check for potentially unused i18n messages

    sh [-x] $SCRIPT [-h]

    OPTIONS:
    h       Display this message

EEOOFF
}

# main()
{
  default

  while getopts h c; do
    case $c in
      h) usage; exit 0;;
      \?) usage; exit 1;;
    esac
  done

  echo "The following MessageDescriptor IDs may be unused:"
  echo ""

  FILES=`find $SRC_DIR -type f -name \*.ts -o -name \*.tsx`

  for MSG_FILE in $MSG_FILES
  do
    if [ ! -f "$MSG_FILE" ]; then
      continue
    fi

    for KEY in `grep "id: '" "$MSG_FILE" | awk -F: '{print $2}' | sed "s|[',]||g"`
    do
      JUNK=`grep "messages.$KEY" $FILES`
      if [ -z "$JUNK" ]; then
        echo "$KEY"
      fi
    done
  done

  exit 0
}
