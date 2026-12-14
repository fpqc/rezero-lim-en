# Remember the prior install before electron-builder runs its uninstaller.
!macro customInit
  Var /GLOBAL useLocalPacks
  StrCpy $useLocalPacks "1"
  ReadRegStr $0 HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
  ReadRegStr $1 HKLM "${INSTALL_REGISTRY_KEY}" InstallLocation
  ${If} $0 != ""
  ${OrIf} $1 != ""
  ${OrIf} ${isUpdated}
    StrCpy $useLocalPacks "0"
    ${If} $0 != ""
    ${AndIf} ${FileExists} "$0\resources\local-packs"
      StrCpy $useLocalPacks "1"
    ${EndIf}
  ${EndIf}
!macroend

!macro customInstall
  ${If} $installMode == "CurrentUser"
  ${AndIf} $useLocalPacks == "1"
    FileOpen $0 "$INSTDIR\resources\local-packs" w
    FileClose $0
  ${EndIf}
!macroend

# Never remove the user's game data during uninstall or an in-place upgrade.
!macro customRemoveFiles
  SetOutPath "$TEMP"
  Delete "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
  Delete "$INSTDIR\${UNINSTALL_FILENAME}"
  Delete "$INSTDIR\chrome_100_percent.pak"
  Delete "$INSTDIR\chrome_200_percent.pak"
  Delete "$INSTDIR\d3dcompiler_47.dll"
  Delete "$INSTDIR\dxcompiler.dll"
  Delete "$INSTDIR\dxil.dll"
  Delete "$INSTDIR\ffmpeg.dll"
  Delete "$INSTDIR\icudtl.dat"
  Delete "$INSTDIR\libEGL.dll"
  Delete "$INSTDIR\libGLESv2.dll"
  Delete "$INSTDIR\LICENSE.electron.txt"
  Delete "$INSTDIR\LICENSES.chromium.html"
  Delete "$INSTDIR\resources.pak"
  Delete "$INSTDIR\snapshot_blob.bin"
  Delete "$INSTDIR\v8_context_snapshot.bin"
  Delete "$INSTDIR\vk_swiftshader_icd.json"
  Delete "$INSTDIR\vk_swiftshader.dll"
  Delete "$INSTDIR\vulkan-1.dll"
  RMDir /r "$INSTDIR\locales"
  RMDir /r "$INSTDIR\resources"
  RMDir "$INSTDIR"
!macroend
