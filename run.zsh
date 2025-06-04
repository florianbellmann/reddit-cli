#!/bin/zsh

DIRECTORY=~/Private/reddit-cli

[ -f ~/.zshrc ] && source ~/.zshrc
cd $DIRECTORY

tsc

node index.js

