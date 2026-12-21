# GitHub 游戏工具接入与样本验证

2026-12-21 的公开仓库快照。星标会变化，请按[仓库名、星标与提交记录](ranking.json)复核。这里使用两个可复查的筛选口径，加上 7 个补充样本，合计 107 个不同仓库。GitHub 主题是仓库自选标签，筛选结果中包含游戏开发工具、素材工具、启动器、截图工具和部分只处理数据的项目。不能据此推断每一款都有截图按钮或插件系统。

- **A 组 50 个**　[按 game-tools 主题和星标排序](https://github.com/search?q=topic%3Agame-tools+is%3Apublic+fork%3Afalse+archived%3Afalse+sort%3Astars&type=repositories)。取公开、非 fork、未归档仓库的前 50 个。公开静态图片回读通过 34 个，另有 1 个动画样本按预期被阻止。
- **B 组 50 个**　按同一条件，对下列 14 个主题各取最多 65 个仓库，合并去重、排除下方条目后按星标取前 50 个。覆盖 OBS、MAA、BetterGI、三月七助手和 Starward 等。公开静态图片回读通过 38 个。
- **C 组 7 个**　补充 ShareX、Flameshot、Umi-OCR、Cap、ksnip、eSearch 和 better-petit-planet。公开静态图片回读通过 5 个。

<details>
<summary>B 组查询参数</summary>

逐个将 `topic:game-tools is:public fork:false archived:false sort:stars` 中的主题名替换为下列值，使用 GitHub GraphQL 仓库搜索。

```text
game-tools, game-tool, game-assistant, game-launcher, screenshot-tool,
game-companion, gaming-tools, genshin-impact, honkai-star-rail,
arknights, game-capture, game-utility, game-helper, game-overlay
```

为减少主题噪声，按完整仓库名或末级名称忽略大小写排除以下条目。这是本次选样规则。

```text
mihomo, recastnavigation, HoYo-Glyphs, Sam-Toki-Mouse-Cursors,
hexo-theme-arknights, HoyoToon, GenshinCelShaderURP, Genshin_Datasets,
ReadMe, ArknightsGameResource, SystemTrayMenu, genshindev/api
```
</details>

## 怎么读结果

**模拟传图**　107 个带项目名称的合成测试卡，使用 6 种分辨率和不同底色、字体大小、数字，运行同一份 SDK 与本机文件入口。核对输入字节一致，并逐像素检查右下角的合成 UID 是否被实色框覆盖。107 组全部通过。这个测试测量通用接口，项目名只是测试编号的一部分。

**公开文件**　77 个仓库各选一张公开图片，含文档截图、预览、素材或占位图。在离线 Chromium 中逐张解码，画入指定黑框，导出 PNG 后再次解码，验证尺寸和黑框像素。链接指向原始出处，[样本清单](samples.json)列有 SHA-256。样本没有逐一标注 UID，不能用于估计真实识别率。另有 1 张动态 WebP 被拒绝，29 个仓库没有纳入可用的公开图片。未在本项目中重新分发这些图片。

**上游程序实测**　没有批量安装、运行或修改第三方程序。这里验证了文件及接口，未验证第三方菜单、自动截图时机、版本差异或原生插件。Steam 闭源客户端也未实测。请在工具实际生成图片或录屏后接入，现有程序无法导出媒体时需要宿主提供入口。

## 常用工具的接入位置

| 工具 | 建议位置 | 对应能力 |
| --- | --- | --- |
| Starward | 截图保存完成或相册中的外部动作 | PNG、AVIF、JXL，导出为普通 PNG |
| BetterGI、MAA、三月七助手 | 明确保存或导出的图片副本 | 本机文件入口或通过 JSON 返回候选框 |
| OBS、Cap | 录制结束且封装已完成 | MP4、MOV、WebM 单段导入，录制后的处理 |
| ShareX | 保存文件后的外部动作 | 传入单张截图，需自行关闭原图自动上传 |
| 只提供剪贴板的工具 | 手动复制图片后切回 MIU | 粘贴识别，复核后复制新图片 |

[调用示例与接口限制](integration.md)　·　[测试复现](verification.md)

## A 组

| 编号 | 仓库与版本 | 星标 | 模拟传图 | 公开文件回读 |
| --- | --- | ---: | --- | --- |
| A01 | [afterschoolstudio/Depot](https://github.com/afterschoolstudio/Depot/tree/11a0b5a6a2fcfc625df3ba011d6b22c95c2800ea) | 233 | 960×540 通过 | [PNG 3104×1980 通过](https://github.com/afterschoolstudio/Depot/blob/11a0b5a6a2fcfc625df3ba011d6b22c95c2800ea/images/depot_screenshot.png) |
| A02 | [KarpTheMagikarp/ArmyOfOne](https://github.com/KarpTheMagikarp/ArmyOfOne/tree/18cfff0be33ec5f627ffc512acfb99cd49d21384) | 177 | 1024×576 通过 | [JPEG 1280×720 通过](https://github.com/KarpTheMagikarp/ArmyOfOne/blob/18cfff0be33ec5f627ffc512acfb99cd49d21384/docs/video-thumb.jpg) |
| A03 | [Summer-Neko/NekoGame](https://github.com/Summer-Neko/NekoGame/tree/ee809cc55421cce94de6bce5eff5630285099588) | 138 | 1440×900 通过 | [PNG 1251×701 通过](https://github.com/Summer-Neko/NekoGame/blob/ee809cc55421cce94de6bce5eff5630285099588/docs/screenshots/01-overview.png) |
| A04 | [Stry233/PetitMaker](https://github.com/Stry233/PetitMaker/tree/b334d02681a93476af30f55582883b2c6470b141) | 128 | 1280×720 通过 | [PNG 1860×772 通过](https://github.com/Stry233/PetitMaker/blob/b334d02681a93476af30f55582883b2c6470b141/docs/media/item-showcase.png) |
| A05 | [narirysu1971/tallyforge](https://github.com/narirysu1971/tallyforge/tree/b2f657e496aead1b587e2fcbc32302419cff0e34) | 119 | 1680×720 通过 | [PNG 1600×1040 通过](https://github.com/narirysu1971/tallyforge/blob/b2f657e496aead1b587e2fcbc32302419cff0e34/docs/02-market-prices.png) |
| A06 | [noccu/umamusu-translate](https://github.com/noccu/umamusu-translate/tree/19f6a1d91a727f608c05db4d6b6fb640d4e665df) | 108 | 900×1200 通过 | [PNG 1656×667 通过](https://github.com/noccu/umamusu-translate/blob/19f6a1d91a727f608c05db4d6b6fb640d4e665df/docs/guide_git_update.png) |
| A07 | [TheoBIET/OpenVI](https://github.com/TheoBIET/OpenVI/tree/015394dd6b3264337bd38309b1f2b24510648945) | 105 | 960×540 通过 | [动态 WebP，已拦截](https://github.com/TheoBIET/OpenVI/blob/015394dd6b3264337bd38309b1f2b24510648945/docs/media/live-day.webp) |
| A08 | [SunkenInTime/icarus](https://github.com/SunkenInTime/icarus/tree/39c5069dc6a10ae2cdb644a248c68b09fb8194d1) | 102 | 1024×576 通过 | 未测 |
| A09 | [hl845740757/BigCat](https://github.com/hl845740757/BigCat/tree/69ffbf4fbe627287d14008715775ebdc41d263fd) | 82 | 1440×900 通过 | [JPEG 1080×2316 通过](https://github.com/hl845740757/BigCat/blob/69ffbf4fbe627287d14008715775ebdc41d263fd/docs/res/ynote_20230530114241.jpg) |
| A10 | [oneroomlife/blyy](https://github.com/oneroomlife/blyy/tree/e8c7d2f9e00b35ba0661c66225249196956230f7) | 80 | 1280×720 通过 | [PNG 1080×2560 通过](https://github.com/oneroomlife/blyy/blob/e8c7d2f9e00b35ba0661c66225249196956230f7/docs/screenshots/%E7%9C%8B%E5%9B%BE%E8%AF%86%E8%88%B0%E5%A8%98.png) |
| A11 | [Andrey1994/game_overlay_sdk](https://github.com/Andrey1994/game_overlay_sdk/tree/fa5b4f3a031229a92c8fe0b7cb33ef480d154ab7) | 80 | 1680×720 通过 | 未测 |
| A12 | [KINGCLCL/SoftMotion](https://github.com/KINGCLCL/SoftMotion/tree/5432360b75409036717df55cf4517b266dd4ab9d) | 76 | 900×1200 通过 | [PNG 415×377 通过](https://github.com/user-attachments/assets/89877a2f-1c47-488d-abd2-9143764647b7) |
| A13 | [bbbbbr/gimp-tilemap-gb](https://github.com/bbbbbr/gimp-tilemap-gb/tree/23a91da48dc862d6f2c796d098dd6be859da8887) | 72 | 960×540 通过 | [PNG 963×733 通过](https://github.com/bbbbbr/gimp-tilemap-gb/blob/23a91da48dc862d6f2c796d098dd6be859da8887/info/gimp-tilemap-plugin-screenshot.png) |
| A14 | [janikowski-dev/Chronicle](https://github.com/janikowski-dev/Chronicle/tree/622d9bc11a5a873dd8ff2d9cdd315b36d78f7b7d) | 72 | 1024×576 通过 | [PNG 1515×1112 通过](https://github.com/janikowski-dev/Chronicle/blob/622d9bc11a5a873dd8ff2d9cdd315b36d78f7b7d/Assets/Dialogue_System_Overview.png) |
| A15 | [apollyon-sys/wardogs-calculator](https://github.com/apollyon-sys/wardogs-calculator/tree/9a6ff05f187b88feb312bede42cadc7d39172f40) | 70 | 1440×900 通过 | [PNG 2559×1439 通过](https://github.com/apollyon-sys/wardogs-calculator/blob/9a6ff05f187b88feb312bede42cadc7d39172f40/assets/preview.png) |
| A16 | [kcweronike/anime-vanguard-trait-reroll-macro](https://github.com/kcweronike/anime-vanguard-trait-reroll-macro/tree/6ae2dfabfa5f77467fc0a77a672f83f716af7f95) | 68 | 1280×720 通过 | 未测 |
| A17 | [spinysynips-code/Gothic-1-Remake-Character-Forge](https://github.com/spinysynips-code/Gothic-1-Remake-Character-Forge/tree/7fa1935c7b0bee4babc72ed7b748522331545799) | 57 | 1680×720 通过 | 未测 |
| A18 | [nu5rgaiusouha99-bit/gothic1-remake-save-fabricator](https://github.com/nu5rgaiusouha99-bit/gothic1-remake-save-fabricator/tree/e07d5702cf9754684b12d0ea67a98382423c8f4c) | 56 | 900×1200 通过 | 未测 |
| A19 | [khimzley/Aim-Lab-Interface-Replica](https://github.com/khimzley/Aim-Lab-Interface-Replica/tree/6b44095a84b94bedd4e053752797d18c0005bcf3) | 56 | 960×540 通过 | 未测 |
| A20 | [MonoranjanChoudhury/fortnite-aimflow-visualizer](https://github.com/MonoranjanChoudhury/fortnite-aimflow-visualizer/tree/e881da064290319c2df13619ba13e88aea9a2342) | 55 | 1024×576 通过 | 未测 |
| A21 | [MrBoxik/SnowRunner-Save-Editor](https://github.com/MrBoxik/SnowRunner-Save-Editor/tree/d8ba31ab22a05313f3f992e192b856f80d50648e) | 55 | 1440×900 通过 | 未测 |
| A22 | [larr-bot/Townfall-Archive-Vault](https://github.com/larr-bot/Townfall-Archive-Vault/tree/7a2c8c641931f301799b1e41a64807ee7dafcbc5) | 53 | 1280×720 通过 | 未测 |
| A23 | [phiredd1-blip/yellow-archive-grimoire](https://github.com/phiredd1-blip/yellow-archive-grimoire/tree/1020f10485a62be6311c89783b7e51aa94eb446e) | 53 | 1680×720 通过 | 未测 |
| A24 | [DranakCorps-bot/EQBuddy](https://github.com/DranakCorps-bot/EQBuddy/tree/cfb1fe267358ad61b1860191fa1daf496095900f) | 48 | 900×1200 通过 | [PNG 1476×2532 通过](https://github.com/DranakCorps-bot/EQBuddy/blob/cfb1fe267358ad61b1860191fa1daf496095900f/docs/screenshots/mobile-map-phone.png) |
| A25 | [kxtools/kx-trainer-free](https://github.com/kxtools/kx-trainer-free/tree/f2f917fcc2cb567d8163a5c85ebbebb50299922e) | 45 | 960×540 通过 | [PNG 873×870 通过](https://github.com/kxtools/kx-trainer-free/blob/f2f917fcc2cb567d8163a5c85ebbebb50299922e/images/kx_trainer_free_imgui_v3.png) |
| A26 | [xLieferant/Save-Edit-Tool](https://github.com/xLieferant/Save-Edit-Tool/tree/b6c86481c61929acfda2f9ee1aec138380f31536) | 40 | 1024×576 通过 | [PNG 1434×934 通过](https://github.com/user-attachments/assets/42938c58-fb40-4ce3-ac80-582d2699c9a9) |
| A27 | [MoguJunn/endfield-gacha](https://github.com/MoguJunn/endfield-gacha/tree/9c8eae94c6f5682776952bb96982d8cda873eb52) | 37 | 1440×900 通过 | [PNG 1440×900 通过](https://github.com/MoguJunn/endfield-gacha/blob/9c8eae94c6f5682776952bb96982d8cda873eb52/docs/screenshots/homepage.png) |
| A28 | [qry6868/PBZ-Editor](https://github.com/qry6868/PBZ-Editor/tree/a5c3fda7dc938e4a6d3e30778dc68e5943d4e982) | 37 | 1280×720 通过 | [PNG 1360×900 通过](https://github.com/qry6868/PBZ-Editor/blob/a5c3fda7dc938e4a6d3e30778dc68e5943d4e982/docs/screenshots/03-saved.zh-CN.png) |
| A29 | [Ker0el/UnrealEngine-Chinese](https://github.com/Ker0el/UnrealEngine-Chinese/tree/d756d79fd78bd691059280096bf72e9ae1eebddc) | 32 | 1680×720 通过 | [PNG 1213×1148 通过](https://github.com/Ker0el/UnrealEngine-Chinese/blob/d756d79fd78bd691059280096bf72e9ae1eebddc/Docs/panel.png) |
| A30 | [flexsurfer/starrupture-planner](https://github.com/flexsurfer/starrupture-planner/tree/9ca8db2702f7b4f52133b54e5800f90095ef9fa6) | 31 | 900×1200 通过 | 未测 |
| A31 | [paradoxie/saveeditor](https://github.com/paradoxie/saveeditor/tree/f5e526901181c9f736a18d71bd36f90fa426c5e7) | 30 | 960×540 通过 | [WEBP 1448×1086 通过](https://github.com/paradoxie/saveeditor/blob/f5e526901181c9f736a18d71bd36f90fa426c5e7/public/images/games/oneshot.webp) |
| A32 | [kamilcieslik/gothic-remake-lockbreaker](https://github.com/kamilcieslik/gothic-remake-lockbreaker/tree/b820c50e970cef4ea7c3e0192b48c296a0d44a56) | 30 | 1024×576 通过 | [PNG 1110×1128 通过](https://github.com/kamilcieslik/gothic-remake-lockbreaker/blob/b820c50e970cef4ea7c3e0192b48c296a0d44a56/demo-desktop.png) |
| A33 | [bbbbbr/gimp-tilemap-helper](https://github.com/bbbbbr/gimp-tilemap-helper/tree/08b9c82ebc9891f48eeaed68c2ffcfefda991843) | 30 | 1440×900 通过 | [PNG 652×626 通过](https://github.com/bbbbbr/gimp-tilemap-helper/blob/08b9c82ebc9891f48eeaed68c2ffcfefda991843/info/Screenshot.png) |
| A34 | [Virtualclamuse/mafia-old-country-save-editor](https://github.com/Virtualclamuse/mafia-old-country-save-editor/tree/e5cc090abc396cdf5bad3ebf65cccf10222ef01d) | 29 | 1280×720 通过 | [PNG 1280×720 通过](https://github.com/user-attachments/assets/19b4fbc5-87bb-48b1-bca3-4c016391e6be) |
| A35 | [thequantumfalcon/spirescope](https://github.com/thequantumfalcon/spirescope/tree/56a7ce452f7c9d688731316958cbfdebbab0071f) | 28 | 1680×720 通过 | [PNG 1024×862 通过](https://github.com/thequantumfalcon/spirescope/blob/56a7ce452f7c9d688731316958cbfdebbab0071f/docs/screenshot-dashboard.png) |
| A36 | [smlu/Urgon](https://github.com/smlu/Urgon/tree/35b98178787c33957886d701f31e3a86ee0a8fd3) | 28 | 900×1200 通过 | [PNG 2115×1225 通过](https://github.com/smlu/Urgon/blob/35b98178787c33957886d701f31e3a86ee0a8fd3/docs/images/babobj3.png) |
| A37 | [dneverson/fallout-shelter-save-editor](https://github.com/dneverson/fallout-shelter-save-editor/tree/9d41e84dd96bc66c6b8bc793c0aecb52ff6a939e) | 28 | 960×540 通过 | [PNG 1544×1276 通过](https://github.com/dneverson/fallout-shelter-save-editor/blob/9d41e84dd96bc66c6b8bc793c0aecb52ff6a939e/docs/screenshots/dwellers.png) |
| A38 | [Sepd0x/pickroute](https://github.com/Sepd0x/pickroute/tree/d57beabade775e6c99e42d99e3413814938e181b) | 27 | 1024×576 通过 | [PNG 2480×1600 通过](https://github.com/Sepd0x/pickroute/blob/d57beabade775e6c99e42d99e3413814938e181b/docs/screenshots/regions.png) |
| A39 | [Fluffy-SC2013/fluffy-open-scp](https://github.com/Fluffy-SC2013/fluffy-open-scp/tree/91c86cb66f1357df0c01476ec8a2e6a2c6b04e37) | 27 | 1440×900 通过 | [PNG 1910×1128 通过](https://github.com/Fluffy-SC2013/fluffy-open-scp/blob/91c86cb66f1357df0c01476ec8a2e6a2c6b04e37/docs/assets/publicity/zh-CN/overview.png) |
| A40 | [N0zoM1z0/awesome-touhou](https://github.com/N0zoM1z0/awesome-touhou/tree/b5bdaa30d5d5cd8a6fc1854f534c8dd1f4b82255) | 27 | 1280×720 通过 | 未测 |
| A41 | [ZhuiLanMin/AzurLua-KIBO](https://github.com/ZhuiLanMin/AzurLua-KIBO/tree/35cbc4011f2fa996e68ba8775b42e84783706592) | 27 | 1680×720 通过 | 未测 |
| A42 | [MurasakiYou/silver-palace-bureau](https://github.com/MurasakiYou/silver-palace-bureau/tree/ee41e1a9f19372fbed9f09f012293aa6bff012a0) | 26 | 900×1200 通过 | [PNG 507×920 通过](https://github.com/MurasakiYou/silver-palace-bureau/blob/ee41e1a9f19372fbed9f09f012293aa6bff012a0/docs/images/settings-en.png) |
| A43 | [powerfulrac/fortnite-pirate-token-guide](https://github.com/powerfulrac/fortnite-pirate-token-guide/tree/9235984fdb0f7a0b361e06d88da12c259cdbdbea) | 26 | 960×540 通过 | [PNG 1280×648 通过](https://github.com/powerfulrac/fortnite-pirate-token-guide/blob/9235984fdb0f7a0b361e06d88da12c259cdbdbea/assets/routes.png) |
| A44 | [chase-000/SnowRunnerTools](https://github.com/chase-000/SnowRunnerTools/tree/9125fa45cae83a1b442bd5899af89c9223b8134e) | 26 | 1024×576 通过 | 未测 |
| A45 | [osyka-yuri/renderpilot](https://github.com/osyka-yuri/renderpilot/tree/80b4172f076e94e4ec9a36890bdb2828daf5e7a9) | 25 | 1440×900 通过 | [WEBP 1924×1397 通过](https://github.com/osyka-yuri/renderpilot/blob/80b4172f076e94e4ec9a36890bdb2828daf5e7a9/docs/screenshot.webp) |
| A46 | [theGreyWanderer-uc/tgwUltima9GL](https://github.com/theGreyWanderer-uc/tgwUltima9GL/tree/fe6c2c9edd8bc5cd8e1bf958bc88c333d793b5b6) | 25 | 1280×720 通过 | [PNG 1920×1080 通过](https://github.com/theGreyWanderer-uc/tgwUltima9GL/blob/fe6c2c9edd8bc5cd8e1bf958bc88c333d793b5b6/website/public/screenshots/u9-0-after.png) |
| A47 | [byronrosas/grapken-core](https://github.com/byronrosas/grapken-core/tree/c23a64027182b6fb599eb0c2988682cd435562fa) | 25 | 1680×720 通过 | [PNG 1691×795 通过](https://github.com/byronrosas/grapken-core/blob/c23a64027182b6fb599eb0c2988682cd435562fa/public/LandingGrapkenExample.png) |
| A48 | [U-LF/Stellaris-Overseer](https://github.com/U-LF/Stellaris-Overseer/tree/9880310e222e6d0b2e90352297fa5a3a85516a71) | 23 | 900×1200 通过 | [PNG 1920×1080 通过](https://github.com/U-LF/Stellaris-Overseer/blob/9880310e222e6d0b2e90352297fa5a3a85516a71/docs/screenshots/overview.png) |
| A49 | [akarnokd/rng-76](https://github.com/akarnokd/rng-76/tree/03b794f5239013672e9c0cc4eca6baef0b8508a2) | 23 | 960×540 通过 | 未测 |
| A50 | [AndroidSix/TapMakerWork](https://github.com/AndroidSix/TapMakerWork/tree/b069ed113a7e79a2859b724e131aef8b2ebe2400) | 20 | 1024×576 通过 | [JPEG 1024×625 通过](https://github.com/AndroidSix/TapMakerWork/blob/b069ed113a7e79a2859b724e131aef8b2ebe2400/docs/guide/step-reconnect.png) |


## B 组

| 编号 | 仓库与版本 | 星标 | 模拟传图 | 公开文件回读 |
| --- | --- | ---: | --- | --- |
| B01 | [obsproject/obs-studio](https://github.com/obsproject/obs-studio/tree/8057a2e642bd3700d3ace9dce987e12d3c99b0b8) | 81374 | 1440×900 通过 | [PNG 1920×1080 通过](https://github.com/obsproject/obs-studio/blob/8057a2e642bd3700d3ace9dce987e12d3c99b0b8/plugins/mac-virtualcam/src/common/data/placeholder.png) |
| B02 | [MaaAssistantArknights/MaaAssistantArknights](https://github.com/MaaAssistantArknights/MaaAssistantArknights/tree/6b6be722bf3b3c9d36b00a7b0531391648983e90) | 25202 | 1280×720 通过 | [PNG 960×700 通过](https://github.com/MaaAssistantArknights/MaaAssistantArknights/blob/6b6be722bf3b3c9d36b00a7b0531391648983e90/docs/.vuepress/public/images/en-us/combat-start-interface-example.png) |
| B03 | [babalae/better-genshin-impact](https://github.com/babalae/better-genshin-impact/tree/d1ff8e6943a789ea4891111f44a80350948dd776) | 19032 | 1680×720 通过 | [JPEG 1913×1052 通过](https://github.com/babalae/better-genshin-impact/assets/15783049/57ab7c3c-709a-4cf3-8f64-1c78764c364c) |
| B04 | [moesnow/March7thAssistant](https://github.com/moesnow/March7thAssistant/tree/d6dc741f7d7192fde75a6547e813a269893108c6) | 13820 | 900×1200 通过 | [PNG 2400×1350 通过](https://github.com/moesnow/March7thAssistant/blob/d6dc741f7d7192fde75a6547e813a269893108c6/assets/screenshot/README.png) |
| B05 | [lutris/lutris](https://github.com/lutris/lutris/tree/017ac727a8c1b3e3522a1927855659f414206205) | 10484 | 960×540 通过 | 未测 |
| B06 | [mg-chao/snow-shot](https://github.com/mg-chao/snow-shot/tree/788303e2cb82e252e21e3dfaf5fa48a8f2dea708) | 9092 | 1024×576 通过 | [PNG 600×600 通过](https://github.com/mg-chao/snow-shot/blob/788303e2cb82e252e21e3dfaf5fa48a8f2dea708/snow_shot/packaging/msix/Assets/Square150x150Logo.scale-400.png) |
| B07 | [PCL-Community/PCL-CE](https://github.com/PCL-Community/PCL-CE/tree/152b548f0d6dfafd0992cb2b11e4f9f203090ff4) | 5311 | 1440×900 通过 | [JPEG 2560×2560 通过](https://github.com/PCL-Community/PCL-CE/blob/152b548f0d6dfafd0992cb2b11e4f9f203090ff4/PCL.Launcher/Assets/Images/Heads/Yunmoan.jpg) |
| B08 | [Scighost/Starward](https://github.com/Scighost/Starward/tree/7970990a251f7dfffe3920204dda12beaa3dbf5e) | 4647 | 1280×720 通过 | [WEBP 1778×1001 通过](https://github.com/user-attachments/assets/d1704d44-fadd-4672-aade-c09584b7f16c) |
| B09 | [LmeSzinc/StarRailCopilot](https://github.com/LmeSzinc/StarRailCopilot/tree/16f49e3192099f51e1be064289857a6c043d7018) | 4220 | 1680×720 通过 | [PNG 1280×824 通过](https://github.com/LmeSzinc/StarRailCopilot/blob/16f49e3192099f51e1be064289857a6c043d7018/doc/README.assets/gui_en.png) |
| B10 | [biuuu/genshin-wish-export](https://github.com/biuuu/genshin-wish-export/tree/c4675ab9c359ce87cd9987d4bd0c5b2ea84a7e0c) | 3827 | 900×1200 通过 | [PNG 1222×696 通过](https://github.com/biuuu/genshin-wish-export/blob/c4675ab9c359ce87cd9987d4bd0c5b2ea84a7e0c/docs/preview.png) |
| B11 | [alejandrobujan/tendedero](https://github.com/alejandrobujan/tendedero/tree/e22a63f7bef9c3986bee8a755d82515678a99b17) | 3647 | 960×540 通过 | [PNG 2400×1280 通过](https://github.com/alejandrobujan/tendedero/blob/e22a63f7bef9c3986bee8a755d82515678a99b17/docs/images/az/hero-dark.png) |
| B12 | [Project-N-E-K-O/N.E.K.O](https://github.com/Project-N-E-K-O/N.E.K.O/tree/c0213e84c8e4acb29a1e2ad1add306222255593a) | 3363 | 1024×576 通过 | [PNG 1919×1079 通过](https://github.com/Project-N-E-K-O/N.E.K.O/blob/c0213e84c8e4acb29a1e2ad1add306222255593a/tests/test_inputs/screenshot.png) |
| B13 | [KartikLabhshetwar/better-shot](https://github.com/KartikLabhshetwar/better-shot/tree/0e005e9ce4bcf0c35f6672367e659039bbb85f90) | 2500 | 1440×900 通过 | [PNG 1120×630 通过](https://github.com/KartikLabhshetwar/better-shot/blob/0e005e9ce4bcf0c35f6672367e659039bbb85f90/Resources/Onboarding/screenshot-demo.png) |
| B14 | [TCNOco/TcNo-Acc-Switcher](https://github.com/TCNOco/TcNo-Acc-Switcher/tree/f29543d6ec98a4015cf6d0845cadd50c8fc0c22c) | 2426 | 1280×720 通过 | [PNG 700×140 通过](https://github.com/TCNOco/TcNo-Acc-Switcher/blob/f29543d6ec98a4015cf6d0845cadd50c8fc0c22c/other/img/DownloadLatestNEW.png) |
| B15 | [sganggs/Stronghold-Protocol](https://github.com/sganggs/Stronghold-Protocol/tree/8c3c6696019b86a3c2340ff0382a557762913ea2) | 2007 | 1680×720 通过 | [JPEG 1600×900 通过](https://github.com/sganggs/Stronghold-Protocol/blob/8c3c6696019b86a3c2340ff0382a557762913ea2/docs/img/theme-guide/regulation-slots.jpg) |
| B16 | [CollapseLauncher/Collapse](https://github.com/CollapseLauncher/Collapse/tree/153c408b6136a531bfcfc206c3e38f84aba5fedb) | 1797 | 900×1200 通过 | [PNG 1280×1032 通过](https://github.com/CollapseLauncher/Collapse/blob/153c408b6136a531bfcfc206c3e38f84aba5fedb/CollapseLauncher/Assets/Images/GameMascot/AiHappy-MonoTransparent.png) |
| B17 | [CM-idea/SnowAir](https://github.com/CM-idea/SnowAir/tree/e90bfe763661a87efe9f41f39462a9d72c399578) | 1603 | 960×540 通过 | [PNG 1244×798 通过](https://github.com/CM-idea/SnowAir/blob/e90bfe763661a87efe9f41f39462a9d72c399578/images/quick-translate.png) |
| B18 | [OneDragon-Anything/StarRailOneDragon](https://github.com/OneDragon-Anything/StarRailOneDragon/tree/1ffd7e082c38bcdb559d2c0a194191ae21514ef0) | 1554 | 1024×576 通过 | [JPEG 960×700 通过](https://github.com/OneDragon-Anything/StarRailOneDragon/blob/1ffd7e082c38bcdb559d2c0a194191ae21514ef0/.github/wiki/sr_app.png) |
| B19 | [MadeBaruna/paimon-moe](https://github.com/MadeBaruna/paimon-moe/tree/cfbce3b75a76aff4f2084f6da7c6e1a5dd5cd02a) | 1543 | 1440×900 通过 | [WEBP 1200×675 通过](https://github.com/MadeBaruna/paimon-moe/blob/cfbce3b75a76aff4f2084f6da7c6e1a5dd5cd02a/static/images/events/To%20the%20Looking-Glass%20the%20Mademoiselle%20Said%201.png) |
| B20 | [Escartem/AnimeStudio](https://github.com/Escartem/AnimeStudio/tree/76234e9f6f5a839504f41f9612719529fe2309a5) | 1496 | 1280×720 通过 | [PNG 2000×1000 通过](https://github.com/user-attachments/assets/fc1decdc-a589-43a2-b965-2d8151d0975f) |
| B21 | [Womsxd/MihoyoBBSTools](https://github.com/Womsxd/MihoyoBBSTools/tree/33a012d8f654b6392d55450d274fff44a0e4b4ee) | 1412 | 1680×720 通过 | 未测 |
| B22 | [tkkcc/ArkLights](https://github.com/tkkcc/ArkLights/tree/4db5e6451a19455c45584dfa6c56095798d76a61) | 1406 | 900×1200 通过 | 未测 |
| B23 | [MrTangLuyao/sniplite](https://github.com/MrTangLuyao/sniplite/tree/6f20f64e8d06820bb2db0777b24eafe1b4ea7dae) | 1398 | 960×540 通过 | [PNG 1200×750 通过](https://github.com/MrTangLuyao/sniplite/blob/6f20f64e8d06820bb2db0777b24eafe1b4ea7dae/pics/zh/demo-long.png) |
| B24 | [wormtql/yas](https://github.com/wormtql/yas/tree/757689f062d0f3c2dc0bd48e16544f5f6e8e78d1) | 1322 | 1024×576 通过 | 未测 |
| B25 | [lacymorrow/crossover](https://github.com/lacymorrow/crossover/tree/d9db2a04d18c51dd4394b2c115e77b9a0b3ed76e) | 1294 | 1440×900 通过 | [PNG 1440×854 通过](https://github.com/lacymorrow/crossover/blob/d9db2a04d18c51dd4394b2c115e77b9a0b3ed76e/docs/changelog/media/site-redesign/pro-section-preview-dark.png) |
| B26 | [wormtql/genshin_artifact](https://github.com/wormtql/genshin_artifact/tree/ca32cf53cc4dc0484f0c2fea56bfb49d0946dce0) | 1282 | 1280×720 通过 | [PNG 256×256 通过](https://github.com/wormtql/genshin_artifact/blob/ca32cf53cc4dc0484f0c2fea56bfb49d0946dce0/src/images/artifacts/Flowerof%20ParadiseLost_flower.png) |
| B27 | [isHarryh/Ark-Pets](https://github.com/isHarryh/Ark-Pets/tree/74c4abd88f5e66bfae772ad5a97283ba64d3c70b) | 1194 | 1680×720 通过 | [PNG 600×400 通过](https://github.com/isHarryh/Ark-Pets/blob/74c4abd88f5e66bfae772ad5a97283ba64d3c70b/docs/imgs/demo_2.png) |
| B28 | [YuehaiTeam/cocogoat](https://github.com/YuehaiTeam/cocogoat/tree/8a00749ee3c54bac4b6c984037b6a11bf7ab57f4) | 1188 | 900×1200 通过 | [PNG 248×288 通过](https://github.com/YuehaiTeam/cocogoat/blob/8a00749ee3c54bac4b6c984037b6a11bf7ab57f4/src/assets/images/paimon.png) |
| B29 | [realskyrin/capcap](https://github.com/realskyrin/capcap/tree/e15e7b6693c13f2baf6e8c7af2a211eb01053385) | 1178 | 960×540 通过 | [PNG 2284×1248 通过](https://github.com/realskyrin/capcap/blob/e15e7b6693c13f2baf6e8c7af2a211eb01053385/images/window-snap.png) |
| B30 | [CMHopeSunshine/LittlePaimon](https://github.com/CMHopeSunshine/LittlePaimon/tree/3b2e89fa66bd3a6254afae38538403844c83e02a) | 1154 | 1024×576 通过 | [JPEG 1090×390 通过](https://github.com/CMHopeSunshine/LittlePaimon/blob/3b2e89fa66bd3a6254afae38538403844c83e02a/LittlePaimon/plugins/Genshin_Calendar/template/sy.jpg) |
| B31 | [SnapXL/SnapX](https://github.com/SnapXL/SnapX/tree/5d6277cf81119bd4840c303eb260b0641220289a) | 1083 | 1440×900 通过 | [PNG 512×512 通过](https://github.com/user-attachments/assets/97fe5498-ea11-42af-ab09-f4c5f46ef4b0) |
| B32 | [frzyc/genshin-optimizer](https://github.com/frzyc/genshin-optimizer/tree/f9aa74f3883dff041a9ffe17a8c72675158972c8) | 1079 | 1280×720 通过 | [PNG 256×256 通过](https://github.com/frzyc/genshin-optimizer/blob/f9aa74f3883dff041a9ffe17a8c72675158972c8/libs/zzz/assets/src/gen/wengines/BashfulDemon/big.png) |
| B33 | [sassiestrhihno/boxshelf-beta](https://github.com/sassiestrhihno/boxshelf-beta/tree/08868a46b29935a2aeabfbd49342f1f3a616b65c) | 1009 | 1680×720 通过 | 未测 |
| B34 | [SnapHutaoRemasteringProject/Snap.Hutao.Remastered](https://github.com/SnapHutaoRemasteringProject/Snap.Hutao.Remastered/tree/4492c1e4ef71a4345fb964d612605af73c1f4c93) | 968 | 900×1200 通过 | [PNG 1476×1476 通过](https://github.com/SnapHutaoRemasteringProject/Snap.Hutao.Remastered/blob/4492c1e4ef71a4345fb964d612605af73c1f4c93/src/Snap.Hutao.Remastered/Snap.Hutao.Remastered/Assets/InAppLogo.png) |
| B35 | [hiitiger/goverlay](https://github.com/hiitiger/goverlay/tree/3ca1f040b180dc6ce84baca093c6f726748461ad) | 921 | 960×540 通过 | 未测 |
| B36 | [xunkong/xunkong](https://github.com/xunkong/xunkong/tree/d018f6078aa6558d305b65bdeabf1f3ecc196066) | 904 | 1024×576 通过 | 未测 |
| B37 | [KimigaiiWuyi/GenshinUID](https://github.com/KimigaiiWuyi/GenshinUID/tree/0ea2aa5417594aef66acd0d3621d23015741e81b) | 877 | 1440×900 通过 | [PNG 1600×600 通过](https://github.com/KimigaiiWuyi/GenshinUID/blob/0ea2aa5417594aef66acd0d3621d23015741e81b/GenshinUID/genshinuid_enka/count_texture2d/title_2.png) |
| B38 | [sunfkny/genshin-gacha-export](https://github.com/sunfkny/genshin-gacha-export/tree/26c32164d52e85ab60a351d973793b1fed05934f) | 867 | 1280×720 通过 | 未测 |
| B39 | [AUTO-MAS-Project/AUTO-MAS](https://github.com/AUTO-MAS-Project/AUTO-MAS/tree/b3b79d9382e91732f7c596815c23979299aa9de0) | 867 | 1680×720 通过 | [PNG 1920×1080 通过](https://github.com/AUTO-MAS-Project/AUTO-MAS/blob/b3b79d9382e91732f7c596815c23979299aa9de0/res/images/Home/BannerDefault.png) |
| B40 | [Playa-Cyrene/Cyrene-Agent](https://github.com/Playa-Cyrene/Cyrene-Agent/tree/a590675e8b59be4abcc51530d2755e6c013230c6) | 841 | 900×1200 通过 | [PNG 1670×940 通过](https://github.com/Playa-Cyrene/Cyrene-Agent/blob/a590675e8b59be4abcc51530d2755e6c013230c6/docs/image/preview.png) |
| B41 | [ToaHartor/GI-cutscenes](https://github.com/ToaHartor/GI-cutscenes/tree/b78654269d093c0367c81c10c49b95d170d7720c) | 831 | 960×540 通过 | 未测 |
| B42 | [Andrewthe13th/Inventory_Kamera](https://github.com/Andrewthe13th/Inventory_Kamera/tree/01e08c0527149ef40083608f50f16a2963293285) | 751 | 1024×576 通过 | 未测 |
| B43 | [shadorki/genshin-impact-wish-simulator](https://github.com/shadorki/genshin-impact-wish-simulator/tree/34f667009a94acf1f8485aef48d2087b99785df4) | 737 | 1440×900 通过 | [PNG 1920×1080 通过](https://github.com/shadorki/genshin-impact-wish-simulator/blob/34f667009a94acf1f8485aef48d2087b99785df4/docs/0236cba43ee34e7100a781778c9f1bc3.png) |
| B44 | [fribbels/hsr-optimizer](https://github.com/fribbels/hsr-optimizer/tree/6be966a6d0f5187a9276517390ddaeca471de76e) | 734 | 1280×720 通过 | [PNG 1346×1423 通过](https://github.com/user-attachments/assets/fccde7c3-c2ec-4d26-bd94-ed36b6f4c231) |
| B45 | [isHarryh/Ark-Unpacker](https://github.com/isHarryh/Ark-Unpacker/tree/dbbdacd53ad82ff4c8cd58f9da6aa83d5e56468c) | 733 | 1680×720 通过 | 未测 |
| B46 | [RafaelGoulartB/Heronite](https://github.com/RafaelGoulartB/Heronite/tree/8bde3aa29b8fa770e9bb6c0307a9875e5949142d) | 712 | 900×1200 通过 | [PNG 1920×1080 通过](https://github.com/RafaelGoulartB/Heronite/blob/8bde3aa29b8fa770e9bb6c0307a9875e5949142d/packaging/linux/screenshots/console.png) |
| B47 | [ArkMowers/arknights-mower](https://github.com/ArkMowers/arknights-mower/tree/a45297cadb7e5fa3d2d430e7bdf63ee29c2209ea) | 711 | 960×540 通过 | [PNG 1435×911 通过](https://github.com/ArkMowers/arknights-mower/blob/a45297cadb7e5fa3d2d430e7bdf63ee29c2209ea/img/settings.png) |
| B48 | [arkntools/arknights-toolbox](https://github.com/arkntools/arknights-toolbox/tree/8ea6e84b14e28b94a6b1d95ff41de803e9c27fe7) | 697 | 1024×576 通过 | 未测 |
| B49 | [1003129155/jietuba](https://github.com/1003129155/jietuba/tree/78e3e4c4fb7b66e8793df82029a3a54ecc075183) | 670 | 1440×900 通过 | [PNG 580×505 通过](https://github.com/user-attachments/assets/60a16100-5edc-4543-9a35-daf05b1e244e) |
| B50 | [TwintailTeam/TwintailLauncher](https://github.com/TwintailTeam/TwintailLauncher/tree/36d23d48c6158a42bee787319975959ffc555944) | 668 | 1280×720 通过 | [PNG 1350×790 通过](https://github.com/TwintailTeam/TwintailLauncher/blob/36d23d48c6158a42bee787319975959ffc555944/screenshots/linux/pic01.png) |


## C 组

| 编号 | 仓库与版本 | 星标 | 模拟传图 | 公开文件回读 |
| --- | --- | ---: | --- | --- |
| C01 | [ShareX/ShareX](https://github.com/ShareX/ShareX/tree/9a806cad31da045b8d474f406a2ddc20280a86df) | 42508 | 1680×720 通过 | [PNG 1240×1240 通过](https://github.com/ShareX/ShareX/blob/9a806cad31da045b8d474f406a2ddc20280a86df/ShareX.Setup/MicrosoftStore/Assets/LargeTile.scale-400.png) |
| C02 | [flameshot-org/flameshot](https://github.com/flameshot-org/flameshot/tree/ef602a517080ba08ac98bdde43a44e9989b19105) | 31963 | 900×1200 通过 | [PNG 877×426 通过](https://github.com/flameshot-org/flameshot/blob/ef602a517080ba08ac98bdde43a44e9989b19105/data/img/preview/usageStatic.png) |
| C03 | [hiroi-sora/Umi-OCR](https://github.com/hiroi-sora/Umi-OCR/tree/83173efc4f4453b41223ea96d63d44534bf0505c) | 49623 | 960×540 通过 | [PNG 1435×850 通过](https://github.com/hiroi-sora/Umi-OCR/assets/56373419/fc2266ee-b9b7-4079-8b10-6610e6da6cf5) |
| C04 | [CapSoftware/Cap](https://github.com/CapSoftware/Cap/tree/992c850f8dfd15cd28855019c95cefead19e5d52) | 26925 | 1024×576 通过 | [PNG 990×654 通过](https://github.com/CapSoftware/Cap/blob/992c850f8dfd15cd28855019c95cefead19e5d52/apps/desktop-gpui/docs/hdr-screenshot.png) |
| C05 | [ksnip/ksnip](https://github.com/ksnip/ksnip/tree/04d28bc9c74e5bfb51490a8c22c210c351b37bc7) | 3417 | 1440×900 通过 | 未测 |
| C06 | [xushengfeng/eSearch](https://github.com/xushengfeng/eSearch/tree/149e5f284fa5fe3b2dbfd05866806f4ff7afb61e) | 7645 | 1280×720 通过 | 未测 |
| C07 | [Sonder9999/better-petit-planet](https://github.com/Sonder9999/better-petit-planet/tree/0bbff28cb52827abf3ae35316617a2254321de6e) | 69 | 1680×720 通过 | [JPEG 1080×1920 通过](https://github.com/user-attachments/assets/4e0403d0-cb42-4bc4-b766-2498db4b938a) |
