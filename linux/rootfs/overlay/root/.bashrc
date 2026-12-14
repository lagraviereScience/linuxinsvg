# ~/.bashrc for root in Linux in SVG.
[ -z "$PS1" ] && return
HISTCONTROL=ignoreboth
HISTSIZE=1000
shopt -s checkwinsize
PS1='\[\e[1;32m\]\u@\h\[\e[0m\]:\[\e[1;34m\]\w\[\e[0m\]\$ '
alias ls='ls --color=auto'
alias ll='ls -la'
