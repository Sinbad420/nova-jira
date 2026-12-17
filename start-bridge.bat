@echo off
cd /d %~dp0
title Nova to Jira bridge
node bridge\bridge.js
pause
