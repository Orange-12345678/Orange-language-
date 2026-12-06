@echo off
rem the same as orange, but "orangeplus new hello" makes an Orange+ file
setlocal
set ORANGE_DEFAULT=plus
"%~dp0orange.exe" %*
