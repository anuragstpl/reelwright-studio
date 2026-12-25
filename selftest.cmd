@echo off
rem Builds the app, then runs its scripted self-test: a window opens, works through every
rem sample and a one-second export, and closes. The report is added to run.log.
rem It also exports the Blocky avatar story sample in full, with its voice-over, to
rem the-new-player.mp4 in this folder.
set "REELWRIGHT_SELFTEST_VIDEO=%~dp0the-new-player.mp4"
call "%~dp0run.cmd" selftest
