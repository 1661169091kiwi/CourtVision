# 第三方组件与模型

网页、Windows 桌面版和 Android 普通版在本机处理视频，球体追踪使用项目自写的视觉算法。独立的 CourtVision AI 本地研究包另含 Vincent Korpelshoek 的 [GridTrackNet](https://github.com/VKorpelshoek/GridTrackNet) 和 Android LiteRT 1.4.1。转换后的模型使用 FP16 卷积权重。该包内附 GridTrackNet-LICENSE.txt、GridTrackNet.txt 和各 LiteRT 组件的许可文件。GridTrackNet 上游仓库的代码采用 MIT，现有训练权重的商用分发范围尚未确认。请将该包限定在本地试验中。

| 组件 | 版本 | 授权与来源 |
| --- | --- | --- |
| TensorFlow.js 与 WASM 后端 | 4.22.0 | [Apache-2.0](Apache-2.0.txt) · [项目](https://github.com/tensorflow/tfjs) · Copyright 2024 Google LLC |
| MoveNet MultiPose Lightning | Google tfJs 1 | [Apache-2.0](Apache-2.0.txt) · [官方模型](https://www.kaggle.com/models/google/movenet/tfJs/multipose-lightning/1) · [官方元数据](https://www.kaggle.com/api/v1/models/list?search=movenet&owner=google) |
| Lucide | 0.468.0 | [ISC 和 MIT 声明](icons-license.txt) · [项目](https://lucide.dev/license) |
| Inter Latin Variable | Fontsource 5.2.5 | [SIL OFL 1.1](font-license.txt) |
| ws，配对服务 | 8.23.2 | [MIT](ws-license.txt) |
| glass-theme | Research Index 样式 | 项目所有者提供的 CSS 与 JS，来源说明保留在文件头。未引入 FlClash 的 Dart 代码或 shader。 |

MoveNet 原始下载地址为 https://www.kaggle.com/api/v1/models/google/movenet/tfJs/multipose-lightning/1/download 。已核对 Google 发布信息中 framework=tfJs、slug=multipose-lightning、versionNumber=1 的 licenseName 为 Apache 2.0。模型文件未改动。下载包 SHA-256 为 988A0E71502C9CBFB7D65B9502A80F75A27F683FA36FB0F727EC65DCD01AD490。

构建与测试用到 esbuild（MIT）和 playwright-core（Apache-2.0），未打进网页运行代码。完整依赖版本见 package-lock.json。分发请保留第三方版权、许可文本和相应声明。CourtVision 自有代码采用 MIT 许可证，见仓库根目录的 LICENSE。

Windows 桌面版使用 Electron 45.7.0，免安装目录中的 LICENSE 与 LICENSES.chromium.html 分别保留 Electron 和 Chromium 相关许可。Windows 构建工具 resedit 3.1.1 采用 MIT，不随程序运行。本项目没有统一授予第三方再分发许可。
