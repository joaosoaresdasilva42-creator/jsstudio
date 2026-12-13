!macro customInstall
  IfFileExists "$EXEDIR\starter-channels.m3u" 0 skip_starter_channels
  CreateDirectory "$APPDATA\JS Studio WebTV"
  ClearErrors
  CopyFiles /SILENT "$EXEDIR\starter-channels.m3u" "$APPDATA\JS Studio WebTV"
  IfErrors 0 skip_starter_channels
  MessageBox MB_ICONSTOP "Não foi possível instalar a lista de canais." /SD IDOK
  Abort
  skip_starter_channels:
!macroend
