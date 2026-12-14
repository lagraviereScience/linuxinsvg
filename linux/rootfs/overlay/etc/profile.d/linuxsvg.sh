# Linux in SVG shell defaults.
export LANG=C.UTF-8
export TERM="${TERM:-xterm-256color}"
# The serial line does not report the window size; the SVG terminal is 80x24.
case "$(tty 2>/dev/null)" in /dev/ttyS*) stty cols 80 rows 24 2>/dev/null ;; esac
