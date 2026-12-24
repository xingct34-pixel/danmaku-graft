# 弹幕嫁接 · Android 0.3.0

支持 JSON 接力包双向传递、离线分集库、选集、手动续看、校准与撤销。可选的 GRAFT_SIGN_DIR 指向已有签名目录，指定后如缺少必要文件会停止构建。首次自行生成的密钥与交付版签名不同，请勿覆盖已安装的交付版。

[下载 APK](https://github.com/xingct34-pixel/danmaku-graft/releases/download/android-v0.3.0/Danmaku-Graft-0.3.0.apk) · [接力示例](sample-relay.json) · [使用说明](手机测试说明.txt)

编译需要本地 JDK 21、Android SDK Platform 35、Build Tools 35 和 Python 3.12+。设置 ANDROID_HOME 或分别指定 GRAFT_BT 与 GRAFT_JAR。将 JDK bin 加入 PATH。在 android 目录运行 python build.py。构建脚本在 local-signing 生成仅用于本机测试的签名材料，不要外发。后续覆盖安装使用同一密钥。

纯 Java 检查在项目目录中运行以下命令。

```
javac -encoding UTF-8 -d build/test src/Track.java src/Digits.java src/Lanes.java src/Shelf.java test/Checks.java test/ShelfChecks.java
java -cp build/test io.danmakugraft.overlaylab.Checks
java -cp build/test io.danmakugraft.overlaylab.ShelfChecks
```

使用说明见 手机测试说明.txt。应用使用系统媒体会话提供的数据，手动计时采用单调时钟。屏幕识别仅在用户发起时处理单帧的亮色时间数字，使用设备字体生成模板，不联网。合成测试只测算法，不包含 Android 系统和厂家权限行为。

在电脑验证接力包可设置 GSON_JAR 指向 Android 命令行工具附带的 Gson，设置 GRAFT_JAR 指向 android.jar，然后运行 python test/relay_check.py input.json returned.json。测试临时替换流式读取器，复用本应用解析、存储和导出逻辑，将输入的接力进度增加 2.125 秒。此测试依赖不会打包进 APK。
