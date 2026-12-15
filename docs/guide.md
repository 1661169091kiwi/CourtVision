# CourtVision 使用与构建指南

[返回项目介绍](../README.md) · [下载安装包](https://github.com/1661169091kiwi/CourtVision/releases/latest)

## Windows 桌面版

在 Windows x64 上完整解压 CourtVision-Windows-x64.zip，打开 CourtVision 文件夹中的 CourtVision.exe。请保留同目录的 resources、locales、DLL 和许可文件。程序使用本机存储，无需另开网页服务器。电脑摄像头需要在系统隐私设置中允许桌面应用使用。

开发时在项目根目录先执行 npm ci，再执行 npm ci --prefix desktop。首次运行桌面端会下载 Electron 运行时。npm run desktop 用于调试，npm run win 生成 dist 下的免安装目录和 ZIP，npm run test:win 从打包后的程序验证摄像头模拟流、录像和重启后的数据。

## 手机导入后没有画面

升级到 1.2.1，按原应用名称选同一版本覆盖安装，保留本机记录。先将录像完整下载到本机，再点「导入录像」。画面出现后可以直接播放，不需要先开鹰眼。若仅看到读取提示，点一次播放试试。

用[合成测试片](../replay-test.mp4)区分文件和设备问题。若测试片有画面，原片提示无法解码，可用视频编辑软件将原片重新导出为 H.264 视频的 MP4，单改后缀无效。若两段都无法播放，记录设备型号、Android 版本及画面提示，检查 Android System WebView 是否可更新。

## CourtVision AI 安卓研究版

在本地构建并安装 CourtVision-Grid.apk 后打开「CourtVision AI」，选网球、开始比赛、确认场线即可。它与普通版分别保存比赛记录。网球实时比赛和录像中的「复盘鹰眼」优先用基础追踪，丢球时自动调用机内 GridTrackNet 补轨迹。角标会显示「AI 启动中」「AI 辅助 · CPU」「AI 辅助 · GPU」或「基础追踪」。持续超时或设备不支持模型时保留基础追踪。匹克球、模拟球场与普通版不运行该模型。

这是独立的离线研究包。模型权重的商业分发范围尚未确认，普通版仍通过 npm run apk 构建，不加入该模型或 LiteRT。详情见[模型验证记录](reports/GridTrackNet验证.md)。

### 重建研究版

如果本机已缓存转换后的模型和 Android 依赖，执行 `npm run apk:grid` 即可。新环境先按下文准备 Android SDK 和 Node。转换使用 Python 3.12、NumPy、h5py、flatbuffers 和 ai-edge-litert 2.4.1。复测另需 opencv-python。使用以下命令准备本地测试资源，脚本会校验源权重和四个 LiteRT 组件的 SHA-256。

```powershell
New-Item -ItemType Directory -Force .scratch/grid-review
Invoke-WebRequest 'https://raw.githubusercontent.com/VKorpelshoek/GridTrackNet/main/model_weights.h5' -OutFile .scratch/grid-review/model_weights.h5
Invoke-WebRequest 'https://raw.githubusercontent.com/VKorpelshoek/GridTrackNet/main/LICENSE' -OutFile .scratch/grid-review/LICENSE
python -m pip install --target .scratch/grid-libs numpy h5py flatbuffers ai-edge-litert==2.4.1 opencv-python
python android/grid/convert.py
npm run apk:grid
```

在网页服务运行时执行 `npm run test:grid`。测试用电脑上的 Python LiteRT 接收浏览器模拟摄像头送出的五帧组，结果经相同的页面回调处理。这个测试进程仅用于本地复现，APK 自带原生推理。还可以用 `python tests/grid_inference.py` 对照旧版 PyTorch 逐帧坐标，此项需要原调研的 .scratch/grid-review/vienna.json 和 hongkong.json。

## Android 单机版

将 [CourtVision.apk](https://github.com/1661169091kiwi/CourtVision/releases/latest/download/CourtVision.apk) 复制到 Android 8.0 及以上的手机或平板安装，建议更新 Android System WebView。打开后选择运动，点「开始比赛」，允许相机，核对近场选手和四角后点「确认并开始」。需要时打开「大屏」或「报分」。其他开关收在「画面选项」里。语音依赖系统中文语音包。

应用仅申请相机权限。页面、计分逻辑和姿态模型都在安装包内，单机运行无需服务器。跨设备配对仅在网页版本提供。记录保存在应用内，卸载前请导出。自动判线仍需人工复核，详见[录像验证报告](reports/验证报告.md)。

开发机用 Windows、Node.js 22、JDK 17、Android SDK Build Tools 35.0.0 和 Platform 36。设置 ANDROID_HOME 指向 SDK，执行 npm ci 后用 npm run apk 重建安装包。脚本会构建网页并验证签名和对齐。当前使用本地测试签名，密钥存放在 %LOCALAPPDATA%\CourtVision\signing，请单独保管，勿随代码分发。覆盖更新需使用同一签名。

## 场边实时模式

1. 在手机或平板的安全网址打开页面。选网球或匹克球，比赛设置中填双方名称、先发方和赛制。
2. 将设备横放在底线后方正中，架高并固定，让白色底线、四角和线外区域入镜。点「开始比赛」并授权相机。页面会优先请求后置镜头，全程不必录制或导入视频。
3. 查看近场姓名，点它可以交换两侧。将四角拖到球场外线交点并确认。自动识别依赖清晰且接近水平的两条白色底线。若场地有多套线或镜头移动，请重新标定。
4. 看到「实时判线」后，按需开启「大屏」和「报分」。保持应用前台运行。设备支持时会尝试阻止屏幕休眠。点选手比分补记赢球，点撤销或时间线更正。录制是独立选项。
5. 网球采用一盘制，6 平抢七。匹克球支持传统发球得分及简化的课堂每球得分。双打以队为单位。个人技术评价和计分须由老师复核。

实时识别结合相邻帧变化、颜色、连通区域、飞行方向与轨迹转折。使用黄绿或橙色球，避免同色衣物和背景干扰。程序以地面透视估算落点，无法精确还原三维球路。只在方向和落点可判断时尝试处理明显出界。回合起点由程序推断，发球方首次过网可能被当成发球。落在场内但发球深度存疑时，程序不自动记发球失误。发球区、触网、截击、二跳、厨房区违例和无人接球需要人工判断。未触发、漏判、发球次序错误或方向判错时请手动纠分。球场模拟只用于体验和验证流程。

## 启动

建议使用 Node.js 24 LTS。在项目目录执行以下命令。已安装依赖时，日常只需最后一条。

```powershell
npm ci
npm run build
npm start
```

默认地址为 http://127.0.0.1:4173 。手机不能用电脑的 127.0.0.1。请使用下列任一方式。

- 将 public 目录完整放在设备信任的 HTTPS 站点根目录。可离线缓存应用、字体与姿态模型。静态托管提供单机功能。跨设备遥控还需要配套 Node 服务和 /pair WebSocket 转发。
- 在自己的可信局域网运行 npm run phone，手机与电脑加入同一 Wi-Fi，在浏览器打开终端显示的 HTTPS 地址。脚本只绑定本机的一个私网 IPv4 地址，默认端口 4443。多网卡可提前指定 $env:HOST。提供设备信任的证书和私钥路径 $env:CERT、$env:KEY。若未设置，脚本用 OpenSSL 在 .scratch 生成自签试用证书。未被设备信任时，浏览器可能拒绝连接或禁用相机。请使用有效证书。无需上传私钥。
- 开启远程计分时，在比赛页底部点「连接计分端」，另一台设备访问同一服务，在设置里点「加入计分」输入 8 位配对码。每场只允许一台控制端。任何知道配对码并能连接该服务的人都可以读写本场比分，请仅在可信网络中使用。关掉连接或离开比赛会释放配对码。控制端只接收两方名称、发球状态和比分，视频不参与同步。

## 录像复盘与教学

- 在「复盘」打开场边录制的比赛，比分牌会随播放、快进和回拖更新。中途开始录制也保留此前比分。开启「复盘鹰眼」可以查看球路，回放不会修改比赛记录。1.2 之前的录像缺少开录时间，中途开录时比分可能与画面错位。
- 导入外部录像后，从头开启「复盘鹰眼」，核对四角并点「确认边界」，再播放。比分从零开始，只计入播放时识别到的明显出界和人工记录。跳过的片段不会自动分析，画面里已有的转播比分也不会被读取。暂停后点选手比分可以补分，点时间线记录可以改判。保存后可点「继续编辑」再调整。
- 安卓端开启外部录像的鹰眼分析时默认用 0.5 倍速，为落点附近的画面留出更多处理时间。手选倍速后会沿用当前选择。设备处理不及或录像跳帧仍可能漏判。
- 用[7 秒合成测试录像](../replay-test.mp4)验证计分。按默认网球单打、A 在近场，从头分析一遍，进度条第 3 秒应显示 15 比 0，第 6 秒应显示 30 比 0。回拖后再播放，比分应保持一致。此片只验证流程。
- 导入本地录像后点「骨架分析」并播放，按播放进度采样。可添加示范视频，对齐两段录像的击球帧后同步播放。时间线支持精彩球回看与串播，不生成剪辑视频文件。
- 姿态由本地 MoveNet MultiPose Lightning 估算。主要角度来自画面中检测框最高的人物，按可见关节取一侧，未做跨帧身份锁定。热图使用脚部采样和标定结果，按半场汇总。姿态样本每条记录最多 12000 组。训练建议按本次统计规则生成。
- 在定点训练中手动点按实际落点或记未命中。教学页可建班、布置任务、逐人考核、写评语并导出 CSV。
- 比赛、录像与姿态保存在当前浏览器的 IndexedDB，班级和偏好在 localStorage。协议、域名、端口或浏览器变更后存储彼此独立。录像为静音，停止后才写入本机，长时间录像会受内存与存储限制。离开页面前结束保存。清除站点数据前先下载所需录像和成绩。

## 测试

```powershell
npm test
# 另一个终端先启动服务，安装 Chrome 后执行以下命令
npm run smoke
# 验证录制起止时间、复盘比分、改判与重复播放
npm run test:replay
# 用两段真实比赛录像模拟相机输入，首次运行会下载测试片段
npm run test:stream
```

若使用不同端口，请先设置 $env:BASE。浏览器测试使用独立数据目录，包含相机模拟流、计分、录像、训练、教学、导出、离线和双端同步。可另放一份有人体全身的 4 秒短片到 .scratch/person.webm，以运行姿态检查。

### 现场验收

每种球分别拍近场和远场的接发球、斜线、底线内外、遮挡、截击及触网。逐球记录人工结论与时间点。分开计算能自动判断的比例、误加分次数、漏记次数和判定延迟，特别核对一发失误、换边和连续回合。未经实测，不能把模拟测试当作比赛判罚准确率。

依赖、许可及模型来源见 [授权说明](../public/NOTICES.md)。
